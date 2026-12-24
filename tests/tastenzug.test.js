import test from 'node:test'
import assert from 'node:assert/strict'
import { naechstes } from '../src/lib/tastenzug.js'

test('Pfeiltasten wählen das nächste Ziel in der Richtung', () => {
  const o = (x, y, breite = 100, hoehe = 50) => ({ x, y, breite, hoehe })
  //  0 1 2   Bühnen
  //  3       breite Ablage darunter
  const l = [o(0, 0), o(110, 0), o(220, 0), o(0, 60, 320)]
  assert.equal(naechstes(l, 0, 'ArrowRight'), 1); assert.equal(naechstes(l, 1, 'ArrowRight'), 2); assert.equal(naechstes(l, 2, 'ArrowLeft'), 1)
  assert.equal(naechstes(l, 2, 'ArrowDown'), 3); assert.equal(naechstes(l, 3, 'ArrowUp'), 0)
  assert.equal(naechstes(l, 0, 'ArrowLeft'), -1); assert.equal(naechstes(l, 0, 'ArrowUp'), -1)
})
