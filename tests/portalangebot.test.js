import test from 'node:test'
import assert from 'node:assert/strict'
import { angebotsDaten, portalVeraltet } from '../src/lib/portalangebot.js'

const pos = [{ pos: 2, bezeichnung: 'Arbeit', menge: 0.5, einheit: 'Std', einzelpreis_netto: 99.99, rabatt_prozent: 0, ust_satz: 19 }, { pos: 1, bezeichnung: 'Beläge', menge: 1, einheit: 'Stk', einzelpreis_netto: 33.33, rabatt_prozent: 0, ust_satz: 19 }, { pos: 3, bezeichnung: 'Buch', menge: 1, einheit: 'Stk', einzelpreis_netto: 10, rabatt_prozent: 0, ust_satz: 7 }]
const n = { nr: 'AN-2026-00012', erstellt_am: '2026-12-27T10:00:00Z', positionen: pos, klein: false }
test('Angebot im Portal: dieselbe Summe wie in der Datenbank (test_110), Positionen in Reihenfolge', () => {
  const d = angebotsDaten(n, { firma: { name: 'X' }, kunde: {} })
  assert.equal(d.brutto, 109.86); assert.equal(d.typ, 'angebot'); assert.equal(d.nr, 'AN-2026-00012'); assert.deepEqual(d.pos.map((p) => p.bezeichnung), ['Beläge', 'Arbeit', 'Buch'])
  assert.equal(angebotsDaten({ ...n, klein: true }, { firma: {} }).brutto, 93.33)
})
test('Geändert heißt: Text, Menge, Preis, Rabatt oder Steuer, nicht die Schreibweise', () => {
  assert.equal(portalVeraltet(n, pos.map((p) => ({ ...p, menge: p.menge.toFixed(3), einzelpreis_netto: p.einzelpreis_netto.toFixed(4), ek_netto: 5, ust_satz: p.ust_satz === 19 ? null : p.ust_satz }))), false)
  assert.equal(portalVeraltet(n, pos.slice(1)), true); assert.equal(portalVeraltet(n, pos.map((p) => ({ ...p, rabatt_prozent: 10 }))), true); assert.equal(portalVeraltet(null, pos), false)
})
