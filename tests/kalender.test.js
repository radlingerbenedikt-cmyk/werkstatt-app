import test from 'node:test'
import assert from 'node:assert/strict'
import { tagStart, plusTage, wochentag, minutenAmTag, zeitAmTag } from '../src/lib/kalender.js'
test('Berliner Kalendertag und Sommerzeit', () => {
 const d = tagStart('2026-03-29T12:00:00Z')
 assert.equal(d.toISOString(), '2026-03-28T23:00:00.000Z')
 assert.equal(plusTage(d,1)-d,23*3600000)
 assert.equal(wochentag(d),0)
 assert.equal(zeitAmTag(d,480).toISOString(),'2026-03-29T06:00:00.000Z')
 assert.equal(minutenAmTag(zeitAmTag(d,480)),480)
})
test('Winterzeit und Tageswechsel', () => {
 const d = tagStart('2026-10-25T12:00:00Z')
 assert.equal(plusTage(d,1)-d,25*3600000)
 assert.equal(zeitAmTag(d,1440).toISOString(),plusTage(d,1).toISOString())
})
