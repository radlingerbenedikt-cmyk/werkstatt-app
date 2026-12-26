import test from 'node:test'
import assert from 'node:assert/strict'
import { besuche, filtern, istArbeit, kmImJahr, kmVerlauf, seitdem, teilNummern } from '../src/lib/fahrzeughistorie.js'

const teil = (id, pos, bezeichnung, artikel, rest = {}) => ({ id, pos, bezeichnung, menge: 1, einheit: 'Stk', artikel, ...rest })
const auftraege = [
  { id: 1, auftragsnr: 'AU-1', status: 'abgerechnet', annahme_am: '2025-03-01T08:00:00Z', fertig_am: '2025-03-02T08:00:00Z', km_stand: 80000, kundenwunsch: 'Bremsen vorne', auftragsposition: [
    { id: 'b', pos: 2, bezeichnung: 'Arbeitszeit', menge: 1.5, einheit: 'Std' },
    teil('a', 1, 'Bremsscheibe', { artikelnr: 'BS-100', herstellernr: '34 11 6 860 912', hersteller: 'ATE', kategorie: 'teil' }, { bestellposition: { artikelnr: 'WM-77' } })] },
  { id: 2, auftragsnr: 'AU-2', status: 'storniert', annahme_am: '2025-05-01T08:00:00Z', auftragsposition: [teil('c', 1, 'Nie eingebaut')] },
  { id: 3, auftragsnr: 'AU-3', status: 'in_arbeit', annahme_am: '2026-01-01T08:00:00Z', kundenwunsch: 'Ölwechsel', auftragsposition: [] },
]
const rechnungen = [
  { id: 'r1', rechnungsnr: 'RE-1', typ: 'rechnung', auftrag_id: 1, rechnungsdatum: '2025-03-03' },
  { id: 'r2', rechnungsnr: 'RE-2', typ: 'rechnung', auftrag_id: null, rechnungsdatum: '2025-06-01', rechnungsposition: [teil('d', 1, 'Wischerblatt', { artikelnr: 'W-600' })] },
  { id: 'r3', rechnungsnr: 'RE-3', typ: 'rechnung', auftrag_id: null, rechnungsdatum: '2025-07-01' },
  { id: 'r4', rechnungsnr: 'RE-4', typ: 'storno', auftrag_id: null, storno_von_id: 'r3', rechnungsdatum: '2025-07-02' },
]

test('Besuche: neueste zuerst, ohne Stornos, keine Rechnung doppelt zum Auftrag', () => {
  const l = besuche(auftraege, rechnungen)
  assert.deepEqual(l.map((b) => b.nr), ['AU-3', 'RE-2', 'AU-1'])
  assert.deepEqual(l[2].positionen.map((p) => p.id), ['a', 'b'])
  assert.deepEqual(l.map((b) => b.offen), [true, false, false])
})
test('Nummern: eigene, Hersteller, Händler, keine doppelt', () => {
  assert.deepEqual(teilNummern(auftraege[0].auftragsposition[1]), ['BS-100', '34 11 6 860 912', 'WM-77'])
  assert.deepEqual(teilNummern({ artikel: { artikelnr: 'X1', herstellernr: 'X1' } }), ['X1'])
  assert.deepEqual(teilNummern({ bezeichnung: 'frei' }), [])
})
test('Suche findet Nummern in jeder Schreibweise, Arbeiten und Wünsche', () => {
  const l = besuche(auftraege, rechnungen), nr = (t, teile) => filtern(l, t, teile).map((b) => [b.nr, b.positionen.length])
  assert.deepEqual(nr('34116860912'), [['AU-1', 1]])
  assert.deepEqual(nr('wm77'), [['AU-1', 1]])
  assert.deepEqual(nr('Bremsen vorne'), [['AU-1', 2]])
  assert.deepEqual(nr('oelwechsel'), [['AU-3', 0]])
  assert.deepEqual(nr('', true), [['RE-2', 1], ['AU-1', 1]])
  assert.deepEqual(nr('gibtsnicht'), [])
})
test('Kilometer seit dem Besuch nur, wenn plausibel', () => {
  assert.deepEqual([seitdem(92400, 80000), seitdem(80000, 80000), seitdem(70000, 80000), seitdem(null, 80000), seitdem(90000, null)], [12400, null, null, null, null])
})
test('Nur Teile: Pauschalen, Gebühren und Arbeitszeit sind keine Teile', () => {
  const l = [{ einheit: 'Std' }, { einheit: 'pausch.' }, { einheit: 'Stk', artikel: { kategorie: 'arbeit' } }, { einheit: 'Stk' }, { einheit: 'L', artikel: { kategorie: 'oel' } }]
  assert.deepEqual(l.map(istArbeit), [true, true, true, false, false])
})

test('km-Verlauf: neuester zuerst, Rückschritt markiert, Fahrzeugstand nur wenn er neu ist', () => {
  const b = (angenommen, km) => ({ angenommen, wann: angenommen, km, nr: 'AU', ziel: '/x' })
  const l = kmVerlauf([b('2026-01-10T08:00:00Z', 50000), b('2025-01-10T08:00:00Z', 35000), b('2025-06-01', null)], { km_stand: 52000, km_datum: '2026-03-01' })
  assert.deepEqual(l.map((x) => [x.km, x.weniger]), [[52000, false], [50000, false], [35000, false]])
  assert.equal(kmImJahr(l), 15000)
  assert.equal(kmVerlauf([b('2026-01-10', 50000)], { km_stand: 50000, km_datum: '2026-01-10' }).length, 1)
  const falsch = kmVerlauf([b('2025-01-10', 145000), b('2026-01-10', 15400)], {})
  assert.deepEqual(falsch.map((x) => x.weniger), [true, false]); assert.equal(kmImJahr(falsch), null)
  assert.equal(kmImJahr(kmVerlauf([b('2026-01-10', 50000), b('2025-12-10', 49000)], {})), null, 'ein Monat reicht nicht für eine Schätzung')
})
