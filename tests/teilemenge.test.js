import test from 'node:test'
import assert from 'node:assert/strict'
import { startmenge, mengeLesen, mengeSchritt, mengeText } from '../src/lib/teilemenge.js'
test('ohne Eingabe wird genau ein Stück zugeordnet', () => {
  assert.equal(mengeLesen(undefined, 5), 1); assert.equal(mengeLesen(undefined, '5.000'), 1); assert.equal(startmenge(0.5), 0.5); assert.equal(mengeLesen(undefined, 0.5), 0.5)
})
test('Menge: Komma erlaubt, Unsinn und zu viel nicht', () => {
  assert.equal(mengeLesen('2,5', 5), 2.5)
  for (const v of ['0', '6', '-1', '', 'x', '1e1', '1.2345']) assert.throws(() => mengeLesen(v, 5), /zwischen 0 und 5/, v)
})
test('Plus und Minus bleiben zwischen 1 und dem Rest', () => {
  assert.equal(mengeSchritt(undefined, 5, 1), '2'); assert.equal(mengeSchritt('5', 5, 1), '5'); assert.equal(mengeSchritt('1', 5, -1), '1'); assert.equal(mengeSchritt('4,5', 5, 1), '5'); assert.equal(mengeSchritt('x', 5, 1), '2')
  assert.equal(mengeText('4.500'), '4,5')
})
