import test from 'node:test'
import assert from 'node:assert/strict'
import { BEREICHE, CHECKS, PUNKTE, bereicheFuer, checksSortiert, fertigeChecks } from '../src/lib/durchsicht.js'

test('Jeder Check besteht aus vorhandenen Prüfpunkten, ohne doppelte, und zeigt sie alle', () => {
  for (const c of CHECKS) {
    assert.ok(c.punkte.every((k) => PUNKTE[k]), c.name); assert.equal(new Set(c.punkte).size, c.punkte.length, c.name)
    assert.deepEqual(bereicheFuer(c.key).flatMap((b) => b.punkte).sort(), [...c.punkte].sort())
  }
  assert.equal(CHECKS.find((c) => c.key === 'gebraucht').punkte.length, Object.keys(PUNKTE).length); assert.equal(bereicheFuer(''), BEREICHE)
})
test('Vollständig heißt: jeder Punkt angekreuzt, ein fehlender reicht für Nein', () => {
  const w = CHECKS.find((c) => c.key === 'winter'), alle = Object.fromEntries(w.punkte.map((k) => [k, { s: 'ok' }]))
  assert.deepEqual(fertigeChecks(alle).map((c) => c.key), ['winter'])
  assert.deepEqual(fertigeChecks({ ...alle, batterie: { notiz: 'nur Notiz' } }), []); assert.deepEqual(fertigeChecks({}), []); assert.deepEqual(fertigeChecks(undefined), [])
  assert.deepEqual(fertigeChecks({ ...alle, batterie: { s: 'jetzt' } }).map((c) => c.key), ['winter'])
})
test('Zur Jahreszeit passender Check steht vorn', () => {
  assert.deepEqual([12, 4, 7].map((m) => checksSortiert(m)[0].key), ['winter', 'fruehjahr', 'urlaub'])
  for (let m = 1; m <= 12; m++) assert.equal(checksSortiert(m).filter((c) => c.monate?.includes(m)).length, 1)
})
