// Holt neue E-Mails aus dem Rechnungs-Postfach und gibt PDF/XML-Anhänge zurück.
// Reine Logik ohne Supabase – damit lokal testbar.

const ERLAUBT = /\.(pdf|xml)$/i
const MIME_OK = /^(application\/(pdf|xml)|text\/xml)$/i
const MAX_BYTES = 15 * 1024 * 1024
const MAX_MAIL = 40 * 1024 * 1024      // größere Mails gar nicht erst laden, sonst bricht die Function bei jedem Lauf ab
const MAX_ANHAENGE = 20

/** Absender, Betreff und Dateiname kommen von außen: ohne Steuer- und Richtungszeichen, begrenzt */
export const sauber = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n)
/** Das Datum setzt der Absender: unlesbar, in der Zukunft oder uralt → jetzt */
export function empfangen(d, jetzt = Date.now()) {
  const t = d ? new Date(d).getTime() : NaN
  return new Date(t > Date.UTC(2000, 0, 1) && t <= jetzt ? t : jetzt).toISOString()
}
const endung = (name, art) => { const e = /xml/i.test(art) ? 'xml' : 'pdf'; const m = /^(.*)\.(pdf|xml)$/i.exec(name); return m ? `${m[1].slice(0, 150) || 'anhang'}.${m[2]}` : `${name.slice(0, 150) || 'anhang'}.${e}` }

export async function abrufen({ ImapFlow, simpleParser, cfg, speichern, max = 50 }) {
  const client = new ImapFlow({
    host: cfg.host, port: Number(cfg.port || 993), secure: cfg.secure !== false,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false, tls: cfg.tls || {},
  })
  const ergebnis = { mails: 0, anhaenge: 0, doppelt: 0, ohneAnhang: 0, abgelehnt: 0, fehler: 0, markiert: 0 }
  // Mails, die nie gelingen, mit dem Stern markieren: Sie bleiben ungelesen und sichtbar, halten aber neue Belege nicht auf
  const markieren = async (uid) => { await client.messageFlagsAdd(String(uid), ['\\Flagged'], { uid: true }); ergebnis.markiert++ }
  await client.connect()
  let lock
  try {
    lock = await client.getMailboxLock(cfg.ordner || 'INBOX')
    const uids = (await client.search({ seen: false, flagged: false }, { uid: true })) || []
    for (const uid of uids.slice(0, max)) {
      try {
      const kopf = await client.fetchOne(String(uid), { size: true }, { uid: true })
      if (kopf?.size > MAX_MAIL) { ergebnis.abgelehnt++; await markieren(uid); continue }
      const msg = await client.fetchOne(String(uid), { source: true }, { uid: true })
      if (!msg?.source) continue
      let mail
      try { mail = await simpleParser(msg.source) } catch { ergebnis.abgelehnt++; await markieren(uid); continue }
      ergebnis.mails++
      const anh = (mail.attachments || []).filter((a) => ERLAUBT.test(a.filename || '') || MIME_OK.test(a.contentType || ''))
      if (!anh.length) ergebnis.ohneAnhang++
      let unvollstaendig = false
      if (anh.length > MAX_ANHAENGE) { ergebnis.abgelehnt += anh.length - MAX_ANHAENGE; unvollstaendig = true }
      for (const a of anh.slice(0, MAX_ANHAENGE)) {
        if (!a.content?.length || a.content.length > MAX_BYTES) { ergebnis.abgelehnt++; unvollstaendig = true; continue }
        const neu = await speichern({
          nachricht_id: sauber(mail.messageId, 500) || `uid-${uid}`,
          absender: sauber(mail.from?.text, 300) || null,
          betreff: sauber(mail.subject, 500) || null,
          empfangen_am: empfangen(mail.date),
          dateiname: endung(sauber(a.filename, 400).replace(/[\\/:*?"<>|]/g, '_'), a.contentType || ''),
          mime_typ: sauber(a.contentType, 100) || null,
          inhalt: a.content,     // Buffer/Uint8Array
        })
        if (neu) ergebnis.anhaenge++
        else ergebnis.doppelt++
      }
      if (unvollstaendig) { await markieren(uid); continue }
      await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true })
      if (cfg.zielordner) {
        try { await client.messageMove(String(uid), cfg.zielordner, { uid: true }) } catch { /* Ordner fehlt – egal */ }
      }
      } catch (e) {
        ergebnis.fehler++
        if (e?.dauerhaft) await markieren(uid).catch(() => {})   // lehnt die Datenbank immer ab; bei Störungen später erneut versuchen
      }
    }
  } finally {
    lock?.release()
    await client.logout().catch(() => {})
  }
  return ergebnis
}

export async function sha256Hex(bytes) {
  const h = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function base64(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
