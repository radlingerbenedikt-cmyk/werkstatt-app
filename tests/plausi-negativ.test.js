import test from 'node:test'
import assert from 'node:assert/strict'
import { pruefeRechnung } from '../src/lib/plausi.js'

const hinweise = (preis) => pruefeRechnung({ pos: [{ pos: 1, bezeichnung: 'Arbeit', menge: 1, einzelpreis_netto: preis }], rechnung: { leistungsdatum: '2026-01-01' } }).filter((h) => /negativ/.test(h.text))
test('Warnung bei negativem Rechnungsbetrag, nicht bei 0 € (Kulanz)', () => {
  assert.equal(hinweise(-50).length, 1)
  assert.equal(hinweise(-50)[0].stufe, 'warn')
  assert.equal(hinweise(0).length, 0)
  assert.equal(hinweise(50).length, 0)
})
