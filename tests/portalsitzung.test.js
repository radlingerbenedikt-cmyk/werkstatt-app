import test from 'node:test'
import assert from 'node:assert/strict'
import { nachweisText, sitzungLesen, sitzungMerken, sitzungVergessen } from '../src/lib/portalsitzung.js'
const ort = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) } }
const T = Date.parse('2026-12-29T10:00:00Z'), in1h = '2026-12-29T11:00:00Z'

test('Sitzung gilt nur für ihren Link und nur bis zum Ablauf', () => {
  const kurz = ort(), lang = ort()
  sitzungMerken('link-a', 's1', in1h, false, T, kurz); sitzungMerken('link-b', 's2', in1h, true, T, lang)
  const l = (link, t = T) => sitzungLesen(link, t, [kurz, lang])
  assert.deepEqual([l('link-a'), l('link-b'), l('link-c'), l('link-a', T + 3600001)], ['s1', 's2', null, null])
  sitzungVergessen('link-a', [kurz, lang]); assert.deepEqual([l('link-a'), l('link-b')], [null, 's2']); assert.equal(kurz.m.size, 0)
})
test('Abgelaufenes fliegt beim Merken hinaus, Kaputtes stört nicht', () => {
  const k = ort(); sitzungMerken('alt', 's', in1h, false, T, k); sitzungMerken('neu', 's', '2026-12-30T10:00:00Z', false, T + 7200000, k)
  assert.deepEqual(Object.keys(JSON.parse(k.m.get('werkstatt-portal'))), ['neu'])
  k.setItem('werkstatt-portal', '{kaputt'); assert.equal(sitzungLesen('neu', T, [k, null]), null); sitzungMerken('x', 's', in1h, false, T, k); assert.equal(sitzungLesen('x', T, [k]), 's')
})
test('Hinweis für die Werkstatt', () => { assert.match(nachweisText(['adresse', 'fin']), /Hausnummer an oder das Ende/); assert.match(nachweisText(['fin']), /letzten vier/); assert.equal(nachweisText([]), null) })
