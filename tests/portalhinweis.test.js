import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hinweisStand, neueVonWerkstatt } from '../src/lib/portalhinweis.js'

test('Hinweis nur für neue Nachrichten der Werkstatt, nicht beim ersten Laden und nicht für eigene', () => {
  const l = [{ id: 1, von: 'werkstatt' }, { id: 2, von: 'kunde' }, { id: 3, von: 'werkstatt' }]
  assert.deepEqual(neueVonWerkstatt(l, null), [])
  assert.deepEqual(neueVonWerkstatt(l, new Set([1])).map((n) => n.id), [3])
  assert.deepEqual(neueVonWerkstatt(l, new Set([1, 2, 3])), [])
})
test('Erlaubnis des Browsers', () => {
  assert.equal(hinweisStand(undefined), typeof Notification === 'undefined' ? 'nein' : hinweisStand(Notification))
  assert.equal(hinweisStand({ permission: 'default' }), 'fragen'); assert.equal(hinweisStand({ permission: 'granted' }), 'geht'); assert.equal(hinweisStand({ permission: 'denied' }), 'nein')
})
