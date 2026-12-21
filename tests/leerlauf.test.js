import test from 'node:test'
import assert from 'node:assert/strict'
import { aktivMerken, leerlaufAbgelaufen, leerlaufMinuten, leerlaufSetzen } from '../src/lib/leerlauf.js'

const neu = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) } }
const T = Date.parse('2026-01-01T08:00:00Z'), MIN = 60000

test('Leerlauf: Standard, Einstellung, ungültiger Wert', () => {
  const s = neu()
  assert.equal(leerlaufMinuten(s), 720)
  leerlaufSetzen(15, s); assert.equal(leerlaufMinuten(s), 15)
  leerlaufSetzen(999999, s); assert.equal(leerlaufMinuten(s), 720)
})
test('Abmelden erst nach Ablauf; frische Anmeldung zählt', () => {
  const s = neu(); leerlaufSetzen(15, s)
  assert.equal(leerlaufAbgelaufen({ jetzt: T, s }), false, 'nichts bekannt')
  aktivMerken(T, s)
  assert.equal(leerlaufAbgelaufen({ jetzt: T + 14 * MIN, s }), false)
  assert.equal(leerlaufAbgelaufen({ jetzt: T + 16 * MIN, s }), true)
  assert.equal(leerlaufAbgelaufen({ jetzt: T + 600 * MIN, angemeldetAm: new Date(T + 599 * MIN).toISOString(), s }), false)
})
