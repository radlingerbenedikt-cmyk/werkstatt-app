import test from 'node:test'
import assert from 'node:assert/strict'
import { kartenPreis, kartenSuche, kartenSumme, kartenText } from '../src/lib/kartentext.js'
import { angebotsnr, istAngebot, vorgangsnr } from '../src/lib/vorgaenge.js'
import { ersetzbar } from '../src/lib/felder.js'

const fest = { nr: 21, name: 'Bremse vorne', beschreibung: 'Scheiben und Beläge', festpreis_netto: '200.00' }
test('Preis: Festpreis, Einzelpreise mit Stundensatz, sonst offen', () => {
  assert.equal(kartenPreis(fest, 90), 200)
  assert.equal(kartenPreis({ festpreis_netto: 0 }, 90), null)
  const einzeln = { name: 'Öl', festpreis_netto: null, paket_position: [{ menge: 0.5, einheit: 'Std', einzelpreis_netto: null }, { menge: 5, einheit: 'L', einzelpreis_netto: 12 }] }
  assert.equal(kartenPreis(einzeln, 90), 105)
  assert.equal(kartenPreis(einzeln, null), null)
  assert.equal(kartenPreis({ festpreis_netto: null, paket_position: [{ menge: 1, einheit: 'Stk', einzelpreis_netto: null, artikel_id: 'x' }] }, 90), null)
  assert.deepEqual(kartenSumme([fest, { name: 'Offen', festpreis_netto: 0 }], 90), { netto: 200, offen: ['Offen'] })
})
test('Text und Suche nach Nummer oder Name', () => {
  assert.equal(kartenText(fest), 'Bremse vorne: Scheiben und Beläge')
  assert.equal(kartenSuche([fest, { nr: 2, name: 'Klima' }], '21').length, 1)
  assert.equal(kartenSuche([fest, { nr: 2, name: 'Klima' }], 'klim')[0].nr, 2)
})
test('Vorgangsnummer: Angebot und Auftrag tragen dieselbe', () => {
  const a = { auftragsnr: 'AU-2026-00012', angebot: 'offen', status: 'angenommen' }
  assert.equal(vorgangsnr(a), '2026-00012'); assert.equal(angebotsnr(a), 'AN-2026-00012'); assert.equal(vorgangsnr(null), '')
  assert.ok(istAngebot(a)); assert.ok(!istAngebot({ ...a, angebot: 'zugesagt' })); assert.ok(!istAngebot({ ...a, angebot: null }))
})
test('Markiert werden Zahlen und Vorgabetexte, keine eigenen Texte', () => {
  const f = (x) => ({ tagName: 'INPUT', inputMode: '', type: 'text', dataset: {}, value: '1', ...x })
  assert.ok(ersetzbar(f({ inputMode: 'decimal' }))); assert.ok(!ersetzbar(f({ inputMode: 'decimal', value: '' }))); assert.ok(!ersetzbar(f({ inputMode: 'numeric', readOnly: true })))
  assert.ok(ersetzbar(f({ dataset: { ersetzen: '' }, value: 'Position' }))); assert.ok(!ersetzbar(f({ dataset: { ersetzen: '' }, value: 'Bremse vorne' }))); assert.ok(!ersetzbar(f({ value: 'Text' })))
})
