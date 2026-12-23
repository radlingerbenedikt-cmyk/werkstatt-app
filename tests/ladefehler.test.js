import test from 'node:test'
import assert from 'node:assert/strict'
import { falls, gibtEsNicht, mitLuecken } from '../src/lib/ladefehler.js'

const nein = (m) => Promise.reject(new Error(m))
const FEHLT = ['Could not find the table \'public.widerruf\' in the schema cache', 'relation "widerruf" does not exist', 'Could not find the function public.x without parameters in the schema cache']
const STOERUNG = ['Failed to fetch', 'canceling statement due to statement timeout', 'Konto nicht freigeschaltet']

test('Ersatz nur, wenn die Migration fehlt; eine Störung bleibt ein Fehler', async () => {
  for (const m of FEHLT) { assert.ok(gibtEsNicht(new Error(m))); assert.deepEqual(await falls(nein(m), []), []) }
  for (const m of STOERUNG) await assert.rejects(falls(nein(m), []), { message: m })
  assert.deepEqual(await falls(Promise.resolve([1]), []), [1])
})

test('Nebenangaben: Seite geht weiter, nennt aber jede Lücke einmal', async () => {
  const [holen, fehlt] = mitLuecken()
  assert.deepEqual(await holen(Promise.resolve([1]), [], 'Bank'), [1])
  assert.deepEqual(await holen(nein(FEHLT[0]), [], 'Widerrufe'), [])
  assert.deepEqual(fehlt, [])
  await holen(nein(STOERUNG[0]), [], 'Mahnungen'); await holen(nein(STOERUNG[1]), [], 'Mahnungen')
  assert.deepEqual(fehlt, ['Mahnungen'])
})
