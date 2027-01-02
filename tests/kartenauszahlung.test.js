import test from 'node:test'
import assert from 'node:assert/strict'
import { istKartenauszahlung, kartenauszahlung, vergebene } from '../src/lib/kartenauszahlung.js'
const z = (id, betrag, datum, art = 'karte') => ({ id, betrag, datum, art })
const u = (betrag, mehr = {}) => ({ betrag, buchungsdatum: '2026-12-10', gegenpartei: 'SumUp Payments Limited', ...mehr })
const ids = (r) => r.passend.map((p) => [p.zahlungen.map((x) => x.id), p.gebuehr])

test('Auszahlung mit Gebühr über zwei Tage wird gefunden, andere Zahlarten und fremde Tage nicht', () => {
  const l = [z(1, 200, '2026-12-08'), z(2, 300, '2026-12-09'), z(3, 50, '2026-12-09', 'bar'), z(4, 999, '2026-11-01'), z(5, 80, '2026-12-11')]
  assert.deepEqual(ids(kartenauszahlung(u(493.05), l)), [[[1, 2], 6.95]])
  assert.deepEqual(ids(kartenauszahlung(u(300), l)), [[[2], 0]])
  assert.deepEqual(ids(kartenauszahlung(u(450), l)), [], '10 % wären keine Gebühr')
  assert.deepEqual(ids(kartenauszahlung(u(493.05), l, new Set([1]))), [], 'schon verbraucht')
})
test('Eine stornierte Kartenzahlung zählt mit Minus', () => {
  assert.deepEqual(ids(kartenauszahlung(u(200), [z(1, 200, '2026-12-08'), z(2, 90, '2026-12-08'), z(3, -90, '2026-12-08')])).map(([i]) => i), [[1], [1, 2, 3]])
})
test('Erkennung: nur Eingänge von Kartenanbietern; Kunden heißen nicht so', () => {
  assert.equal(istKartenauszahlung(u(10, { gegenpartei: 'Max Mustermann', verwendungszweck: 'RE-1' })), false)
  assert.equal(istKartenauszahlung(u(-10)), false)
  assert.equal(istKartenauszahlung(u(10, { gegenpartei: 'PAYONE GmbH' })), true)
  assert.equal(kartenauszahlung(u(10, { gegenpartei: 'Eva Vivaldi' }), []), null)
  assert.deepEqual([...vergebene([{ status: 'ignoriert', notiz: 'Kartenauszahlung SumUp, Gebühr 6,95 € [Zahlung 1, 2]' }, { status: 'offen', notiz: 'Kartenauszahlung [Zahlung 9]' }, { status: 'ignoriert', notiz: 'Miete' }])], [1, 2])
})
