import test from 'node:test'
import assert from 'node:assert/strict'
import { tippSperre } from '../src/lib/doppelt.js'

const knopf = (mehrfach) => { const k = { closest: (s) => (s === '[data-mehrfach]' ? (mehrfach ? k : null) : k) }; return k }
const tipp = (target, type = 'click') => ({ type, target })

test('Zweiter Tipp zählt nicht, solange der erste läuft oder gerade fertig ist', () => {
  const k = knopf(), frei = tippSperre(tipp(k), 1000)
  assert.equal(typeof frei, 'function')
  assert.equal(tippSperre(tipp(k), 9000), false)          // läuft noch, auch nach acht Sekunden
  frei(true)
  assert.equal(tippSperre(tipp(k), 1400), false)
  assert.equal(typeof tippSperre(tipp(k), 1700), 'function')
})
test('Nach Fehler oder Abbruch gleich wieder frei, anderer Knopf immer', () => {
  const k = knopf(); tippSperre(tipp(k), 0)(false)
  assert.equal(typeof tippSperre(tipp(k), 1), 'function')
  assert.equal(typeof tippSperre(tipp(knopf()), 1), 'function')
})
test('Verschachtelte Aktion desselben Tipps, Tastatur, Zeitgeber und Mehrfach-Knöpfe bleiben unberührt', () => {
  const e = tipp(knopf()); tippSperre(e, 0)
  assert.equal(tippSperre(e, 1), null)
  assert.equal(tippSperre(undefined), null); assert.equal(tippSperre(tipp(knopf(), 'keydown')), null)
  const m = knopf(true); assert.equal(tippSperre(tipp(m), 0), null); assert.equal(tippSperre(tipp(m), 1), null)
})
