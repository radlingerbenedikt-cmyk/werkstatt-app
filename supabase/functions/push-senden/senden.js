// Verschickt eine Push-Nachricht an alle aktiven Geräte. Reine Logik – lokal testbar.

/**
 * Nur echte Push-Dienste der Browser-Hersteller. Sonst könnte ein in push_abo eingetragener
 * „Endpunkt“ wie http://interner-dienst/ den Server dazu bringen, beliebige Adressen
 * aufzurufen (SSRF).
 */
const PUSH_DIENSTE = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^(.+\.)?push\.services\.mozilla\.com$/,
  /^(.+\.)?push\.apple\.com$/, /^(.+\.)?notify\.windows\.com$/]
export function endpointErlaubt(endpoint) {
  let u
  try { u = new URL(String(endpoint)) } catch { return false }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false
  return PUSH_DIENSTE.some((r) => r.test(u.hostname))
}

export async function anAlle({ webpush, abos, nachricht, vapid, deaktivieren }) {
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey)
  const payload = JSON.stringify(nachricht)
  const ergebnis = { gesendet: 0, entfernt: 0, fehler: [] }
  await Promise.all(abos.map(async (a) => {
    if (!endpointErlaubt(a.endpoint)) { await deaktivieren(a.id); ergebnis.entfernt++; ergebnis.fehler.push('Unbekannter Push-Dienst – Gerät deaktiviert'); return }
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, payload, { TTL: 60 * 60 * 24 })
      ergebnis.gesendet++
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) { await deaktivieren(a.id); ergebnis.entfernt++ }   // Gerät abgemeldet
      else ergebnis.fehler.push(`${e.statusCode || ''} ${e.message}`)
    }
  }))
  return ergebnis
}

/** Aus Database-Webhook ({type, record}) oder direktem Aufruf ({titel, text, link}) */
export function nachrichtAus(body) {
  const r = body?.record || body || {}
  const t = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '')
  // Nur Seiten der App – eine Nachricht darf nie auf fremde Adressen führen
  const link = /^#\/[a-zA-Z0-9_/?=&%.-]*$/.test(r.link || '') ? r.link : '#/halle'
  return { titel: t(r.titel, 120) || 'Werkstatt', text: t(r.text, 500), link, art: t(r.art, 40) || null }
}
