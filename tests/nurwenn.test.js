import test from 'node:test'
import assert from 'node:assert/strict'
import { kmUebernehmen, nurWenn } from '../src/lib/nurwenn.js'

test('Nur wenn unverändert: leere Werte mit „is null“, alle anderen mit Gleichheit', () => {
  const rufe = [], frage = { is: (...a) => { rufe.push(['is', ...a]); return frage }, eq: (...a) => { rufe.push(['eq', ...a]); return frage } }
  assert.equal(nurWenn(frage, { termin: '2026-12-28T09:00:00Z', buehne_id: null, dauer_min: undefined }), frage)
  assert.deepEqual(rufe, [['eq', 'termin', '2026-12-28T09:00:00Z'], ['is', 'buehne_id', null], ['is', 'dauer_min', null]])
})
test('km-Stand ans Fahrzeug: nie zurück, außer der eigene Tippfehler wird berichtigt', () => {
  assert.equal(kmUebernehmen(null, 100), true); assert.equal(kmUebernehmen(90000, 90000), true); assert.equal(kmUebernehmen(90000, 95000), true)
  assert.equal(kmUebernehmen(90000, 80000), false); assert.equal(kmUebernehmen(90000, 80000, 85000), false); assert.equal(kmUebernehmen(900000, 90000, 900000), true)
  assert.equal(kmUebernehmen(null, 80000, null), true); assert.equal(kmUebernehmen(90000, null, 90000), false); assert.equal(kmUebernehmen(90000, 0), false)
})
