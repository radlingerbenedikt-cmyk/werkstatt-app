import test from 'node:test'
import assert from 'node:assert/strict'
import { anhaengeAlsListe } from '../src/lib/erechnung-import.js'

test('Anhänge als Map (pdf.js ab v6) werden mit id gelistet', () => {
  const m = new Map([['factur-x.xml', { filename: 'factur-x.xml', content: null }]])
  assert.deepEqual(anhaengeAlsListe(m), [{ filename: 'factur-x.xml', content: null, id: 'factur-x.xml' }])
})

test('Anhänge als Objekt (pdf.js bis v5) funktionieren weiter', () => {
  const c = new Uint8Array([60])
  assert.deepEqual(anhaengeAlsListe({ a: { filename: 'x.xml', content: c } }), [{ filename: 'x.xml', content: c, id: 'a' }])
})

test('Keine Anhänge ergibt leere Liste', () => {
  assert.deepEqual(anhaengeAlsListe(null), [])
})
