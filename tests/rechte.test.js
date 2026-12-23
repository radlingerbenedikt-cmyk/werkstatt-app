import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { RECHTE, VORLAGEN, bausteinRecht, darf, rechteText, seitenRecht, umschalten } from '../src/lib/rechte.js'

test('Bank gibt es nur mit Rechnungen', () => {
  assert.deepEqual(umschalten([], 'bank', true), ['rechnungen', 'bank'])
  assert.deepEqual(umschalten(['rechnungen', 'bank', 'lager'], 'rechnungen', false), ['lager'])
})
test('Anzeige und Vorlagen', () => {
  assert.equal(rechteText([]), 'Nur Werkstatt'); assert.equal(rechteText(['lager', 'einkauf']), 'Lager'); assert.equal(rechteText(['preise']), 'Preise')
  for (const [, l] of VORLAGEN) for (const r of l) assert.deepEqual(umschalten(l, r, true), l)
})
test('Unbekannter Stand zeigt alles, bekannter nur Erlaubtes', () => {
  assert.equal(darf('bank', null), true); assert.equal(darf('bank', []), false); assert.equal(darf(null, []), true)
  assert.equal(seitenRecht('/rechnungen/123'), 'rechnungen'); assert.equal(seitenRecht('/halle'), null); assert.equal(seitenRecht('/constructor'), null)
  assert.equal(bausteinRecht('kz_bank'), 'bank'); assert.equal(bausteinRecht('heute'), null)
})
test('App und Datenbank kennen dieselben Rechte', () => {
  const sql = readFileSync(new URL('../supabase/migrations/096_rechte.sql', import.meta.url), 'utf8')
  assert.deepEqual([...sql.match(/alle_rechte\(\)[\s\S]*?select array\[(.*?)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]), RECHTE.map(([k]) => k))
})
