// Holt neue E-Mails aus dem Rechnungs-Postfach und gibt PDF/XML-Anhänge zurück.
// Reine Logik ohne Supabase – damit lokal testbar.

const ERLAUBT = /\.(pdf|xml)$/i
const MIME_OK = /^(application\/(pdf|xml)|text\/xml)$/i
const MAX_BYTES = 15 * 1024 * 1024

export async function abrufen({ ImapFlow, simpleParser, cfg, speichern, max = 50 }) {
  const client = new ImapFlow({
    host: cfg.host, port: Number(cfg.port || 993), secure: cfg.secure !== false,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false, tls: cfg.tls || {},
  })
  const ergebnis = { mails: 0, anhaenge: 0, doppelt: 0, ohneAnhang: 0, abgelehnt: 0, fehler: 0 }
  await client.connect()
  let lock
  try {
    lock = await client.getMailboxLock(cfg.ordner || 'INBOX')
    const uids = (await client.search({ seen: false }, { uid: true })) || []
    for (const uid of uids.slice(0, max)) {
      try {
      const msg = await client.fetchOne(String(uid), { source: true }, { uid: true })
      if (!msg?.source) continue
      const mail = await simpleParser(msg.source)
      ergebnis.mails++
      const anh = (mail.attachments || []).filter((a) => ERLAUBT.test(a.filename || '') || MIME_OK.test(a.contentType || ''))
      if (!anh.length) ergebnis.ohneAnhang++
      let unvollstaendig = false
      for (const a of anh) {
        if (!a.content?.length || a.content.length > MAX_BYTES) { ergebnis.abgelehnt++; unvollstaendig = true; continue }
        const name = a.filename || `anhang.${/xml/i.test(a.contentType) ? 'xml' : 'pdf'}`
        const neu = await speichern({
          nachricht_id: mail.messageId || `uid-${uid}`,
          absender: mail.from?.text || null,
          betreff: mail.subject || null,
          empfangen_am: (mail.date || new Date()).toISOString(),
          dateiname: name,
          mime_typ: a.contentType || null,
          inhalt: a.content,     // Buffer/Uint8Array
        })
        if (neu) ergebnis.anhaenge++
        else ergebnis.doppelt++
      }
      if (unvollstaendig) continue
      await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true })
      if (cfg.zielordner) {
        try { await client.messageMove(String(uid), cfg.zielordner, { uid: true }) } catch { /* Ordner fehlt – egal */ }
      }
      } catch { ergebnis.fehler++ }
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
