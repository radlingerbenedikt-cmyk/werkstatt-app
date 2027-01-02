import test from 'node:test'
import assert from 'node:assert/strict'
import { arbeitsVorschlaege, stammFinden, zeilenAus } from '../src/lib/waechter.js'

const teil = (bezeichnung, mehr = {}) => ({ bezeichnung, menge: 1, einheit: 'Stk', einzelpreis_netto: 50, artikel: { kategorie: 'teil' }, ...mehr })
const arbeit = (bezeichnung, mehr = {}) => ({ bezeichnung, menge: 1, einheit: 'pausch.', einzelpreis_netto: 90, artikel: { kategorie: 'arbeit' }, ...mehr })
const oel = { bezeichnung: 'Motoröl 5W-30', menge: 5, einheit: 'L', einzelpreis_netto: 12, artikel: { kategorie: 'oel' } }
const reifen = { bezeichnung: 'Reifen 205/55 R16', menge: 4, einheit: 'Stk', einzelpreis_netto: 80, artikel: { kategorie: 'reifen' } }
const STAMM = [
  { id: 'o', artikelnr: 'GEB-ALTOEL', bezeichnung: 'Altöl-Entsorgung', kategorie: 'gebuehr', einheit: 'pausch.', ust_satz: 19 },
  { id: 'r', artikelnr: 'GEB-ALTREIFEN', bezeichnung: 'Altreifen-Entsorgung je Reifen', kategorie: 'gebuehr', einheit: 'Stk', ust_satz: 19 },
  { id: 'm', artikelnr: 'AW-MONTAGE', bezeichnung: 'Reifenmontage inkl. Wuchten je Rad', kategorie: 'arbeit', einheit: 'Stk', ust_satz: 19 },
  { id: 'v', artikelnr: 'AW-VERMESS', bezeichnung: 'Achsvermessung', kategorie: 'arbeit', einheit: 'pausch.', ust_satz: 19 }]
const ids = (pos, o) => arbeitsVorschlaege(pos, { artikel: STAMM, stundensatz: 95, ...o }).map((v) => v.id)

test('Teile ohne Arbeit: passende Arbeit als Vorschlag, eine Stunde zum Stundensatz', () => {
  const [v] = arbeitsVorschlaege([teil('Bremsbeläge vorne')], { artikel: STAMM, stundensatz: 95 })
  assert.deepEqual([v.id, v.name, v.menge, v.einheit, v.preis, v.vor], ['bremse', 'Bremsen erneuern', 1, 'Std', 95, false])
  assert.deepEqual(ids([teil('Starterbatterie 70 Ah')]), ['batterie'])
  assert.deepEqual(ids([teil('Kupplungssatz')]), ['kupplung'])
  assert.deepEqual(ids([teil('Anhängerkupplung')]), [], 'eine Anhängerkupplung ist keine Kupplung')
})

test('Steht die Arbeit schon da, kommt nichts: als eigene Arbeit, als Paket oder nach Stunden', () => {
  assert.deepEqual(ids([teil('Bremsbeläge vorne'), arbeit('Bremsen vorne erneuern')]), [])
  assert.deepEqual(ids([teil('Bremsbeläge vorne'), arbeit('Arbeitszeit', { einheit: 'Std', artikel: null })]), [])
  assert.deepEqual(ids([arbeit('Bremsen-Paket'), teil('inkl. Bremsbeläge', { einzelpreis_netto: 0 })]), [], 'Inhalt eines Pakets')
  assert.deepEqual(ids([teil('Scheibenwischer')]), [])
  assert.deepEqual(ids([]), [])
})

test('Öl und Reifen: Entsorgung und Montage aus dem Stamm, Menge je Reifen', () => {
  assert.deepEqual(ids([oel]), ['oelwechsel', 'altoel'])
  assert.deepEqual(ids([oel, arbeit('Ölwechsel')]), ['altoel'])
  assert.deepEqual(ids([{ ...oel, menge: 1 }]), [], 'ein Liter zum Nachfüllen')
  assert.deepEqual(ids([oel, arbeit('Ölwechsel'), { ...arbeit('Altöl-Entsorgung'), artikel: { kategorie: 'gebuehr' } }]), [])
  const l = arbeitsVorschlaege([reifen], { artikel: STAMM })
  assert.deepEqual(l.map((v) => [v.id, v.menge, v.artikel?.id, v.vor]), [['montage', 4, 'm', true], ['altreifen', 4, 'r', false]])
})

test('Gestoppte Zeit ohne Arbeit: auf die Viertelstunde, ersetzt die Einbau-Vorschläge', () => {
  const l = arbeitsVorschlaege([teil('Bremsbeläge')], { zeitMinuten: 100, stundensatz: 95 })
  assert.deepEqual(l.map((v) => [v.id, v.menge, v.preis, v.vor]), [['zeit', 1.75, 95, true]])
  assert.deepEqual(ids([teil('Bremsbeläge')], { zeitMinuten: 20 }), ['bremse'])
})

test('Fahrwerk: Achsvermessung auch dann, wenn nach Stunden berechnet wird', () => {
  assert.deepEqual(ids([teil('Spurstangenkopf links'), arbeit('Arbeitszeit', { einheit: 'Std', artikel: null })]), ['vermessen'])
  assert.deepEqual(ids([teil('Spurstangenkopf'), arbeit('Spurstangenkopf ersetzt'), arbeit('Achsvermessung')]), [])
})

test('Rechnung: Fehlendes aus dem Auftrag mit genau der fehlenden Menge und dem Preis von dort', () => {
  const auftragPos = [{ ...teil('Filter'), id: 'a', artikel_id: 'f', menge: 3 }, { ...arbeit('Ölwechsel'), id: 'b', rabatt_prozent: 10 }, { ...arbeit('Altöl-Entsorgung'), id: 'c' }]
  const l = arbeitsVorschlaege([{ ...teil('Filter'), artikel_id: 'f', menge: 1 }, oel], { artikel: STAMM, stundensatz: 95, auftragPos })
  assert.deepEqual(l.map((v) => [v.id, v.menge, v.preis, v.vor]), [['auftrag-a', 2, 50, false], ['auftrag-b', 1, 90, false], ['auftrag-c', 1, 90, false]], 'Ölwechsel und Altöl nicht doppelt vorschlagen')
  const [z, , w] = zeilenAus(l, { ab: 3 })
  assert.deepEqual([z.pos, z.artikel_id, z.menge, z.einzelpreis_netto, w.pos], [3, 'f', 2, 50, 5])
  // zweimal dieselbe Arbeit im Auftrag, einmal berechnet: nur eine fehlt
  const doppelt = [{ ...arbeit('Prüfen'), id: 'x' }, { ...arbeit('Prüfen'), id: 'y' }]
  assert.deepEqual(arbeitsVorschlaege([arbeit('Prüfen')], { auftragPos: doppelt }).map((v) => [v.id, v.menge]), [['auftrag-y', 1]])
})

test('Stammsuche: Nummer vor Name, nur aktive Arbeiten und Gebühren, nie ein Teil', () => {
  assert.equal(stammFinden(STAMM, { nummer: /ALTOEL/, name: /reifen/i }).id, 'o')
  assert.equal(stammFinden([{ ...STAMM[0], aktiv: false }], { nummer: /ALTOEL/ }), null)
  assert.equal(stammFinden([{ ...STAMM[0], kategorie: 'teil' }], { nummer: /ALTOEL/ }), null)
  const [z] = zeilenAus(arbeitsVorschlaege([oel, arbeit('Ölwechsel')], { artikel: STAMM }), { preise: new Map([['o', 4.5]]) })
  assert.deepEqual([z.artikel_id, z.einzelpreis_netto, z.ust_satz], ['o', 4.5, 19])
})
