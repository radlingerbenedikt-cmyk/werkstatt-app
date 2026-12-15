import { test } from 'node:test'
import assert from 'node:assert/strict'
import { download } from '../src/lib/format.js'
test('Abbruch beim Ersatzformat meldet keinen erfolgreichen Download', async () => {
  let calls = 0
  globalThis.window = { claude: { use: async () => ({ save: async () => {
    calls++
    throw { code: calls === 1 ? 'rejected_extension' : 'declined' }
  } }) } }
  assert.equal(await download('test', 'test.xml', 'text/xml'), false)
  assert.equal(calls, 2)
  delete globalThis.window
})

import { ausLokal, lokalInput, isoDatum, uhr } from '../src/lib/format.js'
test('Berliner Winter- und Sommerzeit unabhängig vom Gerät', () => {
  assert.equal(ausLokal('2026-01-15T08:00'), '2026-01-15T07:00:00.000Z')
  assert.equal(ausLokal('2026-07-15T08:00'), '2026-07-15T06:00:00.000Z')
  assert.equal(lokalInput('2026-07-15T06:00:00Z'), '2026-07-15T08:00')
  assert.equal(isoDatum(new Date('2026-07-15T22:30:00Z')), '2026-07-16')
  assert.equal(uhr('2026-07-15T06:00:00Z'), '08:00')
})
test('Zeitumstellung hat dokumentierte Auflösung', () => {
  assert.equal(ausLokal('2026-10-25T02:30'), '2026-10-25T00:30:00.000Z')
  assert.equal(ausLokal('2026-03-29T02:30'), '2026-03-29T01:30:00.000Z')
})
