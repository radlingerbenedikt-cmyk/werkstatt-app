import test from 'node:test'
import assert from 'node:assert/strict'
import { kartenTexte, letzteMonate, zusatzErtrag } from '../src/lib/zusatzertrag.js'

const pakete = [
  { id: 'a', name: 'Ölwechsel', gruppe: 'arbeit', paket_position: [{ bezeichnung: 'Ölwechsel' }, { bezeichnung: 'Probefahrt kurz' }] },
  { id: 'k', nr: 70, name: 'Wasserablauf gereinigt', gruppe: 'kleinigkeit', paket_position: [{ bezeichnung: 'Wasserablauf gereinigt' }, { bezeichnung: 'Probefahrt kurz' }, { bezeichnung: 'Arbeitszeit' }] },
  { id: 'e', nr: 41, name: 'Radschraube fest', beschreibung: 'gelöst', gruppe: 'erschwernis', festpreis_netto: 25, paket_position: [{ bezeichnung: 'Schraube' }] },
]
test('Texte der Karten: Festpreis mit Beschreibung, nichts Mehrdeutiges', () => {
  assert.deepEqual([...kartenTexte(pakete).keys()], ['Wasserablauf gereinigt', 'Radschraube fest', 'Radschraube fest – gelöst'])
})
test('Letzte Monate über den Jahreswechsel', () => {
  assert.deepEqual(letzteMonate('2027-02-10', 4), ['2027-02', '2027-01', '2026-12', '2026-11'])
})
test('Summen je Monat, Storno hebt auf, Fremdes zählt nicht', () => {
  const re = [{ id: '1', typ: 'rechnung', rechnungsdatum: '2026-12-01' }, { id: '2', typ: 'rechnung', rechnungsdatum: '2026-12-31' }, { id: '3', typ: 'rechnung', rechnungsdatum: '2026-11-30' }, { id: '4', typ: 'storno', rechnungsdatum: '2026-12-02' }]
  const p = (rechnung_id, bezeichnung, menge, einheit, betrag_netto) => ({ rechnung_id, bezeichnung, menge, einheit, betrag_netto })
  const [d, n] = zusatzErtrag(pakete, [p('1', 'Wasserablauf gereinigt', '0.25', 'Std', '21.25'), p('1', 'Radschraube fest – gelöst', 1, 'pausch.', '25.00'), p('1', 'Ölwechsel', 1, 'Std', 85),
    p('2', 'Wasserablauf gereinigt', 0.25, 'Std', 21.25), p('4', 'Wasserablauf gereinigt', -0.25, 'Std', -21.25), p('3', 'Radschraube fest – gelöst', 1, 'pausch.', 25), p('fehlt', 'Wasserablauf gereinigt', 1, 'Std', 99)], re, ['2026-12', '2026-11'])
  assert.deepEqual([d.kleinigkeit, d.erschwernis, d.summe, d.stunden, d.belege, d.mit], [21.25, 25, 46.25, 0.25, 1, 1])
  assert.deepEqual(d.karten.map((k) => [k.name, k.summe, k.belege]), [['Radschraube fest', 25, 1], ['Wasserablauf gereinigt', 21.25, 1]])
  assert.deepEqual([n.summe, n.mit, n.belege], [25, 1, 1])
})
