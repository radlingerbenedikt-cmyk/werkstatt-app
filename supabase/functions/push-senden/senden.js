// Verschickt eine Push-Nachricht an alle aktiven Geräte. Reine Logik – lokal testbar.
export async function anAlle({ webpush, abos, nachricht, vapid, deaktivieren }) {
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey)
  const payload = JSON.stringify(nachricht)
  const ergebnis = { gesendet: 0, entfernt: 0, fehler: [] }
  await Promise.all(abos.map(async (a) => {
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
  return { titel: r.titel || 'Werkstatt', text: r.text || '', link: r.link || '#/halle', art: r.art || null }
}
