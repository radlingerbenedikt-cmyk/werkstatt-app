import { test } from 'node:test'
import assert from 'node:assert/strict'
import { portalStatus, portalAbholung } from '../src/lib/portalstatus.js'
test('Portal zeigt nur erreichte Statusstufen', () => {
  assert.deepEqual(portalStatus('in_arbeit').stufen.map(s => s.erreicht), [true,true,false])
  assert.equal(portalStatus('fertig').stufen[2].aktuell, true)
})
test('Unbekannter Status behauptet keinen Fortschritt', () => {
  assert.equal(portalStatus('unbekannt').bekannt, false)
  assert.ok(portalStatus(null).stufen.every(s => !s.erreicht && !s.aktuell))
})
test('Abholung in Berliner Zeit, nur für offene Arbeit', () => {
  assert.match(portalAbholung('2026-12-03T12:00:00Z','in_arbeit'), /13:00/)
  assert.equal(portalAbholung('ungültig','angenommen'), null)
  assert.equal(portalAbholung('2026-12-03T12:00:00Z','fertig'), null)
})
