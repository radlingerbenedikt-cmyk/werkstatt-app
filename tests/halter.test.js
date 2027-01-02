import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cockpitGueltig, gespiegelt, kameraWunsch } from '../src/lib/halter.js'

test('Cockpit: unlesbare Werte ergeben die Grundstellung', () => {
  const grund = { an: false, seite: 'links', kamera: 'vorne', kameraSonst: 'hinten' }
  for (const x of [null, undefined, {}, 'x', { an: 'ja', seite: 'oben', kamera: 1, kameraSonst: [] }]) assert.deepEqual(cockpitGueltig(x), grund)
  assert.deepEqual(cockpitGueltig({ an: true, seite: 'rechts', kamera: 'hinten', kameraSonst: 'vorne' }), { an: true, seite: 'rechts', kamera: 'hinten', kameraSonst: 'vorne' })
})
test('Scanner: gespiegelt wird nur, was zum Nutzer zeigt', () => {
  assert.equal(gespiegelt('vorne', 'user'), true); assert.equal(gespiegelt('vorne', undefined), true)
  assert.equal(gespiegelt('vorne', 'environment'), false, 'Gerät hat nur eine Rückkamera: Schrift bleibt lesbar')
  assert.equal(gespiegelt('hinten', 'user'), true); assert.equal(gespiegelt('hinten', undefined), false)
})
test('Scanner: Kamera ist ein Wunsch, kein Muss', () => {
  assert.equal(kameraWunsch('vorne').video.facingMode, 'user'); assert.equal(kameraWunsch('hinten').video.facingMode, 'environment')
  assert.doesNotMatch(JSON.stringify([kameraWunsch('vorne'), kameraWunsch('hinten')]), /exact|min/)
})
test('Installiert lässt sich die App auch quer benutzen', () => {
  assert.equal(JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url))).orientation, 'any')
})
