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

test('Starterbatterie ohne Einbau: Hinweis auf 7,50 € Pfand (§ 19 BattDG), mit Einbau nicht', () => {
  const pos = (...l) => l.map(([bezeichnung, kategorie], i) => ({ pos: i + 1, bezeichnung, menge: 1, einheit: 'Stk', einzelpreis_netto: 90, kategorie }))
  const pfand = (...l) => pruefeRechnung({ pos: pos(...l), rechnung: { leistungsdatum: '2026-01-01' } }).filter((h) => /Pfand/.test(h.text)).length
  assert.deepEqual([pfand(['Batterie 70 Ah EFB', 'teil']), pfand(['Starterbatterie Varta', 'teil']), pfand(['Autobatterie', 'teil'], ['Batterie einbauen', 'arbeit']), pfand(['Batterie 70 Ah', 'teil'], ['Batteriepfand', 'gebuehr']), pfand(['Batterie Funkschlüssel CR2032', 'teil'])], [1, 1, 0, 0, 0])
})
