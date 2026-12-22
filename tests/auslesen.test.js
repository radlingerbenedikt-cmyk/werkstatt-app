import test from 'node:test'
import assert from 'node:assert/strict'
import { ausleseFehler } from '../src/lib/auslesen.js'
const antwort = (status, body) => ({ message: 'Edge Function returned a non-2xx status code', context: new Response(JSON.stringify(body), { status }) })
test('Auslesen: Meldung ist immer deutsch und sagt, wie es weitergeht', async () => {
  assert.equal(await ausleseFehler(null, { km: 1 }), null)
  assert.match(await ausleseFehler({ message: 'Failed to send a request to the Edge Function', context: new TypeError('Failed to fetch') }), /von Hand eintragen.*lieferschein-lesen/)
  assert.match(await ausleseFehler(antwort(404, { code: 'NOT_FOUND', message: 'Requested function was not found' })), /von Hand eintragen/)
  assert.match(await ausleseFehler(antwort(401, { message: 'x' })), /neu anmelden/)
  assert.match(await ausleseFehler(antwort(502, {})), /gestört \(Fehler 502\)/)
  assert.equal(await ausleseFehler(antwort(429, { error: 'Tagesgrenze erreicht' })), 'Auslesen fehlgeschlagen: Tagesgrenze erreicht')
  assert.equal(await ausleseFehler(null, { error: 'unlesbar' }), 'Auslesen fehlgeschlagen: unlesbar')
})
