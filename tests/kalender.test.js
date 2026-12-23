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

test('Bahnen: gleichzeitige Termine stehen nebeneinander, einzelne bekommen die volle Breite', async () => {
  const { bahnen } = await import('../src/lib/kalender.js')
  const l = [{ id: 'a', von: 480, bis: 600 }, { id: 'b', von: 540, bis: 660 }, { id: 'c', von: 600, bis: 700 }, { id: 'd', von: 700, bis: 760 }]
  assert.deepEqual(bahnen(l), { a: [0, 2], b: [1, 2], c: [0, 2], d: [0, 1] })
  assert.deepEqual(bahnen([]), {})
})
test('Uhrzeiten: Öffnungszeit im Raster, belegt auch bei teilweiser Überschneidung', async () => {
  const { uhrzeiten } = await import('../src/lib/kalender.js')
  const l = uhrzeiten({ zeiten: ['08:00', '12:00'], raster: 60, dauer: 60, belegt: [{ von: 570, bis: 630 }] })
  assert.deepEqual(l, [{ min: 480, belegt: false }, { min: 540, belegt: true }, { min: 600, belegt: true }, { min: 660, belegt: false }])
  assert.equal(uhrzeiten({}).length, 18)
})
