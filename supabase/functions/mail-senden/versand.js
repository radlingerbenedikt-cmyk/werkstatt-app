/**
 * Mail-Versand – reine Logik ohne Deno-Abhängigkeit (damit lokal testbar).
 *
 * Zwei Wege:
 *  1. SMTP über Port 465 (z. B. Gmail mit App-Passwort, Strato, IONOS, web.de …)
 *     Hinweis: Supabase Edge Functions sperren ausgehend Port 25 und 587 – daher 465.
 *  2. Resend-API (https://resend.com) über HTTPS, wenn RESEND_API_KEY gesetzt ist.
 */

const EMAIL = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]{2,}$/
const MAX_ANHANG_BYTES = 15 * 1024 * 1024
const MAX_TEXT = 50000
/** Nur was die App selbst verschickt. Mit einem gestohlenen Konto lassen sich so keine Programme oder HTML-Seiten versenden. */
const ANHANG_TYP = { pdf: 'application/pdf', xml: 'application/xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', csv: 'text/csv', ics: 'text/calendar' }

/** Der Inhalt muss zur Endung passen: sonst ließe sich ein Programm als rechnung.pdf über das Firmenpostfach verschicken */
const ANFANG = { pdf: 'JVBER', png: 'iVBORw0KGgo', jpg: '/9j/', jpeg: '/9j/' }
function inhaltPasst(endung, base64) {
  if (ANFANG[endung]) return base64.startsWith(ANFANG[endung])
  const s = base64.slice(0, 8192)
  return !atob(s.slice(0, s.length - (s.length % 4))).includes('\0')   // Textformate enthalten keine Nullzeichen
}

function liste(x) {
  if (!x) return []
  return (Array.isArray(x) ? x : String(x).split(/[;,]/)).map((s) => s.trim()).filter(Boolean)
}

/** Prüft die Anfrage aus der App und baut eine saubere Nachricht */
export function pruefe(body, cfg) {
  const an = liste(body?.an)
  const cc = liste(body?.cc)
  if (!an.length) throw new Error('Kein Empfänger angegeben.')
  for (const a of [...an, ...cc]) if (!EMAIL.test(a)) throw new Error(`Ungültige E-Mail-Adresse: ${a}`)
  if (an.length + cc.length > 10) throw new Error('Zu viele Empfänger (max. 10).')
  const betreff = String(body?.betreff || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 300)
  if (!betreff) throw new Error('Betreff fehlt.')
  const text = String(body?.text || '').trim()
  if (!text) throw new Error('Nachrichtentext fehlt.')
  if (text.length > MAX_TEXT) throw new Error('Nachrichtentext zu lang.')
  let gesamt = 0
  if ((body?.anhaenge || []).length > 10) throw new Error('Zu viele Anhänge (max. 10).')
  const anhaenge = (body?.anhaenge || []).map((a) => {
    if (!a?.dateiname || !a?.base64) throw new Error('Anhang unvollständig.')
    const dateiname = String(a.dateiname).replace(/[\\/:*?"<>|\r\n]/g, '_')
    const endung = /\.([a-z]+)$/i.exec(dateiname)?.[1].toLowerCase()
    const typ = ANHANG_TYP[endung]
    if (!typ) throw new Error(`Dieser Dateityp wird nicht verschickt: ${dateiname}`)
    if (typeof a.base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(a.base64)) throw new Error(`Anhang ist nicht korrekt kodiert: ${dateiname}`)
    if (!inhaltPasst(endung, a.base64)) throw new Error(`Der Inhalt passt nicht zum Dateityp: ${dateiname}`)
    gesamt += Math.floor((a.base64.length * 3) / 4)
    return { dateiname, base64: a.base64, typ }
  })
  if (gesamt > MAX_ANHANG_BYTES) throw new Error('Anhänge zu groß (max. 15 MB).')
  const absender = cfg.from || cfg.user
  if (!absender) throw new Error('Absender nicht konfiguriert (MAIL_FROM oder SMTP_USER fehlt).')
  return {
    von: cfg.fromName ? `"${cfg.fromName.replace(/"/g, '')}" <${absender}>` : absender,
    an,
    cc,
    antwortAn: body?.antwortAn && EMAIL.test(body.antwortAn) ? body.antwortAn : undefined,
    betreff,
    text,
    anhaenge,
  }
}

/** Versendet die Nachricht. nodemailer wird hereingereicht (Deno: npm:nodemailer, Node: require) */
export async function sende(nodemailer, cfg, msg) {
  if (cfg.resendKey) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(30000),
      headers: { Authorization: `Bearer ${cfg.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: msg.von,
        to: msg.an,
        cc: msg.cc.length ? msg.cc : undefined,
        reply_to: msg.antwortAn,
        subject: msg.betreff,
        text: msg.text,
        attachments: msg.anhaenge.map((a) => ({ filename: a.dateiname, content: a.base64 })),
      }),
    })
    const out = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(`Resend: ${out.message || res.status}`)
    return { id: out.id, weg: 'resend' }
  }

  if (!cfg.host || !cfg.user || !cfg.pass) {
    throw new Error('Mailversand nicht eingerichtet: SMTP_HOST, SMTP_USER und SMTP_PASS (bzw. RESEND_API_KEY) als Supabase-Secrets setzen.')
  }
  const port = Number(cfg.port || 465)
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port,
    secure: port === 465,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 15000,
    greetingTimeout: 10000,
    socketTimeout: 30000,
    ...(cfg.tls ? { tls: cfg.tls } : {}),
  })
  try {
    const info = await transport.sendMail({
      from: msg.von,
      to: msg.an.join(', '),
      cc: msg.cc.length ? msg.cc.join(', ') : undefined,
      replyTo: msg.antwortAn,
      subject: msg.betreff,
      text: msg.text,
      attachments: msg.anhaenge.map((a) => ({ filename: a.dateiname, content: a.base64, encoding: 'base64', contentType: a.typ })),
    })
    return { id: info.messageId, weg: 'smtp' }
  } catch (e) {
    const m = String(e?.message || e)
    if (/535|534|Invalid login|Username and Password not accepted/i.test(m)) {
      throw new Error('Anmeldung am Mailserver fehlgeschlagen. Bei Gmail ein App-Passwort verwenden (Google-Konto → Sicherheit → App-Passwörter).')
    }
    if (/ETIMEDOUT|ECONNREFUSED|timeout/i.test(m)) {
      throw new Error(`Mailserver ${cfg.host}:${port} nicht erreichbar. Port 465 verwenden – 25 und 587 sind in Supabase gesperrt.`)
    }
    throw new Error('Versand fehlgeschlagen: ' + m)
  } finally {
    transport.close?.()
  }
}
