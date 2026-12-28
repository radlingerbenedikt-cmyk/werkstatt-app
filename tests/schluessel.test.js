import { test } from 'node:test'
import assert from 'node:assert/strict'
import { freiesFach, imFach, schluesselbrett } from '../src/lib/schluessel.js'

test('Schlüsselfach: gleiche Schreibweisen, freies Fach, Reihenfolge', () => {
  const l = [{ id: 'a', schluessel_fach: '10' }, { id: 'b', schluessel_fach: 'Fach 2' }, { id: 'c', schluessel_fach: '01' }, { id: 'd', schluessel_fach: ' ' }, { id: 'e', schluessel_fach: null }, { id: 'f', schluessel_fach: 'Haken 2' }]
  assert.deepEqual(imFach(l, ' 2 ').map((a) => a.id), ['b', 'f']); assert.deepEqual(imFach(l, '1', 'c'), []); assert.deepEqual(imFach(l, ''), []); assert.deepEqual(imFach(l, '0'), [])
  assert.equal(freiesFach(l), '3'); assert.equal(freiesFach([]), '1')
  assert.deepEqual(schluesselbrett(l).map((a) => [a.id, a.doppelt]), [['c', false], ['b', true], ['f', true], ['a', false]])
})
