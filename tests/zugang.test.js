import test from 'node:test'
import assert from 'node:assert/strict'
import { zugangAuswerten, kontenAnzeige } from '../src/lib/zugang.js'

test('Zugang: freigeschaltet, gesperrt, Migration fehlt, offline', () => {
  assert.equal(zugangAuswerten({ data: { freigeschaltet: true } }), 'frei')
  assert.equal(zugangAuswerten({ data: { freigeschaltet: false } }), 'gesperrt')
  assert.equal(zugangAuswerten({ error: { code: '42501', message: 'Konto nicht freigeschaltet' } }), 'gesperrt')
  assert.equal(zugangAuswerten({ error: { code: 'PGRST202' } }), 'frei', '054 noch nicht eingespielt')
  assert.equal(zugangAuswerten({ error: { message: 'Failed to fetch' } }), 'frei', 'offline')
  assert.equal(zugangAuswerten(), 'frei')
})

test('Kontenliste: wartende zuerst', () => {
  const l = kontenAnzeige([
    { id: 1, freigeschaltet: true, angelegt: '2026-01-01' },
    { id: 2, freigeschaltet: false, angelegt: '2026-03-01' },
    { id: 3, freigeschaltet: true, angelegt: '2025-01-01' },
  ])
  assert.deepEqual(l.map((k) => [k.id, k.status]), [[2, 'wartet'], [3, 'freigeschaltet'], [1, 'freigeschaltet']])
})

test('Zweite Anmeldestufe: Code fehlt oder Einrichtung nötig', () => {
  assert.equal(zugangAuswerten({ data: { freigeschaltet: false, zwei_faktor: 'code' } }), 'code')
  assert.equal(zugangAuswerten({ data: { freigeschaltet: false, zwei_faktor: 'einrichten' } }), 'einrichten')
  assert.equal(zugangAuswerten({ data: { freigeschaltet: false, zwei_faktor: null } }), 'gesperrt')
  assert.equal(zugangAuswerten({ data: { freigeschaltet: true, zwei_faktor: 'ok' } }), 'frei')
})
