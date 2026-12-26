import test from 'node:test'
import assert from 'node:assert/strict'
import { vorgaenge } from '../src/lib/vorgaenge.js'
import { artSummen, block, blockTausche, positionsArt, pruefePositionen } from '../src/lib/positionsart.js'
import { navAktiv, navFiltern } from '../src/lib/design.js'

const p = (id, bezeichnung, mehr = {}) => ({ id, bezeichnung, menge: 1, einheit: 'Stk', einzelpreis_netto: 10, ...mehr })

test('Vorgang: Angebot, Auftrag und Rechnung in einer Zeile, Rechnung ohne Auftrag eigene Zeile', () => {
  const a = (id, status) => ({ id, status, annahme_am: `2026-01-0${id}` })
  const r = (id, mehr) => ({ id, typ: 'rechnung', status: 'festgeschrieben', summe_brutto: 100, erstellt_am: '2026-01-05', zahlung: [], ...mehr })
  const l = vorgaenge([a(1, 'abgerechnet'), a(2, 'angenommen'), a(3, 'abgerechnet'), a(4, 'storniert')], [
    r('x', { auftrag_id: 1, erstellt_am: '2026-01-01' }), r('s', { auftrag_id: 1, typ: 'storno', storno_von_id: 'x', erstellt_am: '2026-01-02' }), r('y', { auftrag_id: 1, erstellt_am: '2026-01-03' }),
    r('z', { auftrag_id: 3, zahlung: [{ betrag: 100 }] }), r('frei', {})])
  const v = Object.fromEntries(l.map((x) => [x.key, x]))
  assert.equal(l.length, 5); assert.equal(l[0].key, 'rfrei')
  assert.equal(v.a1.rechnung.id, 'y'); assert.equal(v.a1.offen, true)          // stornierte zählt nicht, die neue ist offen
  assert.equal(v.a2.offen, true); assert.equal(v.a2.ziel, '/auftraege/2')
  assert.equal(v.a3.offen, false); assert.equal(v.a4.offen, false); assert.equal(v.rfrei.auftrag, null)
  assert.equal(vorgaenge([a(1, 'fertig')], null)[0].rechnung, null)            // ohne Recht auf Rechnungen
})

test('Art der Position und Summen', () => {
  assert.equal(positionsArt(p(1, 'Bremse')), 'teil'); assert.equal(positionsArt(p(1, 'Arbeit', { einheit: 'Std' })), 'zeit')
  assert.equal(positionsArt(p(1, 'Inspektion', { einheit: 'pausch.' })), 'paket'); assert.equal(positionsArt(p(1, 'inkl. Ölfilter', { einzelpreis_netto: 0 })), 'paket')
  assert.equal(positionsArt(p(1, 'Altöl-Entsorgung', { einheit: 'pausch.', artikel: { kategorie: 'gebuehr' } })), 'sonst')
  assert.deepEqual(artSummen([p(1, 'A'), p(2, 'B', { menge: 2 }), p(3, 'Std', { einheit: 'Std' })]), [{ art: 'teil', anzahl: 2, netto: 30 }, { art: 'zeit', anzahl: 1, netto: 10 }])
})

test('Ziehen: Paket nimmt seine Teile mit, die Tausche führen genau zur gezeigten Reihenfolge', () => {
  const pos = [p('P', 'Inspektion', { einheit: 'pausch.' }), p('i', 'inkl. Öl', { einzelpreis_netto: 0 }), p('j', 'inkl. Filter', { einzelpreis_netto: 0 }), p('a', 'A'), p('b', 'B')], ids = pos.map((x) => x.id)
  assert.deepEqual(block(pos, 'P'), ['P', 'i', 'j']); assert.deepEqual(block(pos, 'i'), ['i'])
  assert.deepEqual(blockTausche(ids, block(pos, 'P'), 'a', true).reihe, ['a', 'P', 'i', 'j', 'b'])
  for (const id of ids) for (const z of ids) for (const nach of [true, false]) {
    const { reihe, tausche } = blockTausche(ids, block(pos, id), z, nach), l = [...ids]
    for (const [x, y] of tausche) { const i = l.indexOf(x), j = l.indexOf(y); assert.equal(Math.abs(i - j), 1); [l[i], l[j]] = [y, x] }
    assert.deepEqual(l, reihe)
  }
})

test('Plausibilität beim Schreiben: je Position, ohne Fehlalarm bei Paketteilen', () => {
  const h = pruefePositionen([p('1', 'Position', { einzelpreis_netto: 0 }), p('2', 'Arbeit', { einheit: 'Std', einzelpreis_netto: 0 }), p('3', 'Teuer', { ek_netto: 20 }), p('4', 'gut')])
  assert.match(h.je['1'].map((x) => x.text).join(), /Bezeichnung fehlt/); assert.match(h.je['2'][0].text, /ohne Preis/); assert.match(h.je['3'][0].text, /unter Einkauf/); assert.equal(h.je['4'], undefined)
  const paket = pruefePositionen([p('P', 'Inspektion', { einheit: 'pausch.' }), p('i', 'inkl. Filter', { einzelpreis_netto: 0, ek_netto: 5, artikel: { kategorie: 'teil' } })])
  assert.deepEqual(paket, { je: {}, allgemein: [] })
  assert.match(pruefePositionen([p('1', 'Bremse')]).allgemein[0].text, /keine Arbeit/)
  assert.deepEqual(pruefePositionen([]), { je: {}, allgemein: [] })
})

test('Menü: Aufträge und Rechnungen liegen unter Vorgänge und bleiben auffindbar', () => {
  assert.ok(navAktiv('/auftraege/1', '/vorgaenge')); assert.ok(navAktiv('/rechnungen', '/vorgaenge')); assert.ok(!navAktiv('/bank', '/vorgaenge'))
  const nav = [{ links: [['/vorgaenge', 'x', 'Vorgänge', 'Angebote Aufträge Rechnungen'], ['/bank', 'b', 'Bank']] }]
  assert.deepEqual(navFiltern(nav, 'rechnung')[0].links.map((l) => l[2]), ['Vorgänge'])
})
