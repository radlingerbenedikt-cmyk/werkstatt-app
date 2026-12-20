import test from 'node:test'
import assert from 'node:assert/strict'
import { pruefeEingabe, MAX_DATEI_BYTES } from '../supabase/functions/lieferschein-lesen/eingabe.js'
import { endpointErlaubt, anAlle } from '../supabase/functions/push-senden/senden.js'

const b64 = (n) => Buffer.alloc(n, 7).toString('base64')

test('Lieferschein: erlaubte Aufrufe der App', () => {
  assert.equal(pruefeEingabe({ datei_base64: b64(100), media_type: 'application/pdf' }).block.type, 'document')
  assert.equal(pruefeEingabe({ datei_base64: b64(100), media_type: 'image/jpeg', modus: 'kennzeichen' }).block.type, 'image')
  assert.equal(pruefeEingabe({ datei_base64: b64(100), media_type: 'application/pdf', modus: 'hu' }).modus, 'hu')
  const p = pruefeEingabe({ modus: 'positionen', text: 'Bremsen vorne ' + 'x'.repeat(5000) })
  assert.ok(p.block.text.length <= 'Diktat: '.length + 4000)
})

test('Lieferschein: Missbrauch wird abgelehnt', () => {
  assert.throws(() => pruefeEingabe(null), /Ungültige Anfrage/)
  assert.throws(() => pruefeEingabe({ datei_base64: b64(10), media_type: 'text/html' }), /Nur PDF/)
  assert.throws(() => pruefeEingabe({ datei_base64: b64(10), media_type: 'image/svg+xml' }), /Nur PDF/)
  assert.throws(() => pruefeEingabe({ datei_base64: b64(MAX_DATEI_BYTES + 3), media_type: 'application/pdf' }), /zu groß/)
  assert.throws(() => pruefeEingabe({ datei_base64: 'abc<script>', media_type: 'image/png' }), /kodiert/)
  assert.throws(() => pruefeEingabe({ datei_base64: b64(10), media_type: 'image/png', modus: 'freitext' }), /Unbekannter Modus/)
  assert.throws(() => pruefeEingabe({ modus: 'positionen', text: { a: 1 } }), /Kein Text/)
})

test('Push: nur echte Push-Dienste per HTTPS', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/abc', 'https://updates.push.services.mozilla.com/wpush/v2/x',
    'https://web.push.apple.com/QX', 'https://wns2-db5p.notify.windows.com/w/?token=x']) assert.equal(endpointErlaubt(ok), true, ok)
  for (const nein of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evil.example/push.apple.com',
    'https://127.0.0.1/x', 'https://user:pw@fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x', 'kein-url', null]) assert.equal(endpointErlaubt(nein), false, String(nein))
})

test('Push: fremde Endpunkte werden nicht aufgerufen, sondern deaktiviert', async () => {
  const aufgerufen = []; const deaktiviert = []
  const webpush = { setVapidDetails() {}, sendNotification: async (abo) => { aufgerufen.push(abo.endpoint) } }
  const r = await anAlle({ webpush, vapid: {}, nachricht: { titel: 't' }, deaktivieren: async (id) => deaktiviert.push(id),
    abos: [{ id: 1, endpoint: 'https://fcm.googleapis.com/fcm/send/a' }, { id: 2, endpoint: 'http://169.254.169.254/latest/meta-data' }] })
  assert.deepEqual(aufgerufen, ['https://fcm.googleapis.com/fcm/send/a'])
  assert.deepEqual(deaktiviert, [2])
  assert.equal(r.gesendet, 1)
})
