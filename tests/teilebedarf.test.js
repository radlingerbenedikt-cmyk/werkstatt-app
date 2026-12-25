import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bestellpakete, teilebedarf } from '../src/lib/teilebedarf.js'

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
