import test from 'node:test'
import assert from 'node:assert/strict'
import { portalAktiv } from '../src/lib/kundenlink.js'

test('Kundenlink: gültig, abgelaufen, bald abgelaufen', () => {
  const jetzt = Date.parse('2026-12-22T12:00:00Z')
  const k = (portal_bis) => ({ portal_token: 't', portal_bis })
  assert.equal(portalAktiv(k('2026-12-22T12:00:01Z'), 0, jetzt), true)
  assert.equal(portalAktiv(k('2026-12-22T12:00:00Z'), 0, jetzt), false)
  assert.equal(portalAktiv(k('2027-01-10T00:00:00Z'), 30, jetzt), false, 'zu knapp zum Verschicken')
  assert.equal(portalAktiv(k(null), 0, jetzt), false)
  assert.equal(portalAktiv({ portal_token: 't' }, 0, jetzt), true, 'vor Migration 075')
  assert.equal(portalAktiv({ portal_token: null, portal_bis: '2099-01-01' }, 0, jetzt), false)
  assert.equal(portalAktiv(undefined), false)
})
