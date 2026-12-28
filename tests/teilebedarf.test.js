import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bestellpakete, teileAmpel, teileBis, teilebedarf } from '../src/lib/teilebedarf.js'

const auftraege = [{ id: 'spaet', annahme_am: '2026-12-20' }, { id: 'frueh', annahme_am: '2026-12-01' }]
const p = (id, auftrag_id, o = {}) => ({ id, auftrag_id, pos: 1, artikel_id: 'filter', menge: 1, bezeichnung: id, artikel: { kategorie: 'teil', bestandsgefuehrt: true }, ...o })
const stand = (positionen, bestellt = [], lager = []) => Object.fromEntries(teilebedarf(auftraege, positionen, new Map(bestellt), new Map(lager)).map((z) => [z.id, z.stand]))

test('Lagerteile bekommt der ältere Auftrag, der Rest ist zu bestellen', () => {
  assert.deepEqual(stand([p('b', 'spaet'), p('a', 'frueh')], [], [['filter', 1]]), { a: 'lager', b: 'fehlt' })
  assert.deepEqual(stand([p('a', 'frueh', { menge: '3' })], [], [['filter', 2]]), { a: 'fehlt' })
  assert.deepEqual(stand([p('a', 'frueh')], [], [['filter', -4]]), { a: 'fehlt' })
})
test('Schon Bestelltes und Geliefertes wird nicht noch einmal angeboten, Storniertes schon', () => {
  const b = (id, bp, o) => p(id, 'frueh', { bestellposition_id: bp, artikel: { kategorie: 'teil', bestandsgefuehrt: false }, ...o })
  assert.deepEqual(stand([b('a', 1), b('b', 2), b('c', 3), b('d', 4), b('e', null, { wareneingang_position_id: 9 }), b('f', null)],
    [[1, { status: 'entwurf' }], [2, { status: 'bestellt' }], [3, { status: 'storniert' }], [4, { status: 'geliefert' }]]), { a: 'entwurf', b: 'unterwegs', c: 'fehlt', d: 'da', e: 'da', f: 'fehlt' })
})
test('Arbeit, Fremdleistung, freie Texte und fremde Aufträge sind keine Teile', () => {
  assert.deepEqual(stand([p('a', 'frueh', { artikel: { kategorie: 'arbeit' } }), p('b', 'frueh', { artikel_id: null, artikel: null }), p('c', 'zu'), p('d', 'frueh', { menge: -1 })]), {})
})
test('Je Auftrag und Lieferant eine Bestellung, ohne Lieferant keine', () => {
  const z = [p('a', 'frueh'), p('b', 'frueh'), p('c', 'frueh'), p('d', 'spaet')], von = { a: 'x', b: 'y', c: 'x', d: 'x' }
  assert.deepEqual(bestellpakete(z, (r) => von[r.id]).map((k) => [k.p_auftrag, k.p_lieferant, k.p_positionen.join('')]), [['frueh', 'x', 'ac'], ['frueh', 'y', 'b'], ['spaet', 'x', 'd']])
  assert.throws(() => bestellpakete(z, () => ''), /fehlt der Lieferant/)
})
test('Teile-Ampel je Termin: Unbestelltes geht vor, ohne Teile keine Ampel; freitags zählt schon der Montag', () => {
  const z = (auftrag_id, stand) => ({ auftrag_id, stand, bezeichnung: stand })
  const m = teileAmpel([z('a', 'unterwegs'), z('a', 'fehlt'), z('b', 'da'), z('b', 'unterwegs'), z('c', 'lager'), z('c', 'da'), z('d', 'entwurf')])
  assert.deepEqual([...m].map(([k, v]) => [k, v.farbe, v.text]), [['a', 'rot', '1 Teil noch nicht bestellt'], ['b', 'gelb', '1 Teil unterwegs'], ['c', 'gruen', 'Teile sind da'], ['d', 'rot', '1 Teil noch nicht bestellt']])
  assert.match(m.get('a').genau, /Noch nicht bestellt: fehlt. Unterwegs: unterwegs/); assert.equal(m.get('x'), undefined)
  assert.deepEqual(['2026-12-28', '2027-01-01', '2027-01-02', '2027-01-03'].map(teileBis), ['2026-12-29', '2027-01-04', '2027-01-04', '2027-01-04'])
})
