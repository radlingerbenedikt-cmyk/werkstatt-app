import test from 'node:test'
import assert from 'node:assert/strict'
import { arbzgHinweise, monat, nichtDa, pauseVorschlag, saldoText, summen, wocheLesen, wochenstunden } from '../src/lib/arbeitszeit.js'

test('Saldo, Sollstunden und Monat', () => {
  assert.deepEqual([150, -45, 0, null, 6005].map(saldoText), ['+2:30', '−0:45', '0:00', '0:00', '+100:05'])
  assert.deepEqual(wocheLesen(['8', '7,5', '8', '8', '5', '', undefined]), [8, 7.5, 8, 8, 5, 0, 0]); assert.equal(wochenstunden(['8.00', '7.50']), 15.5)
  assert.throws(() => wocheLesen(['25']), /Mo/); assert.throws(() => wocheLesen([]), /mindestens/); assert.throws(() => wocheLesen(['acht']))
  assert.deepEqual([monat('2026-12-28'), monat('2026-12-01', 1), monat('2026-03-31', -1)], [['2026-12-01', '2026-12-31'], ['2027-01-01', '2027-01-31'], ['2026-02-01', '2026-02-28']])
  assert.deepEqual(summen([{ soll_min: 480, ist_min: 500 }, { soll_min: 0, ist_min: 60 }]), { soll: 480, ist: 560 })
  assert.equal(pauseVorschlag('2026-12-28T06:00:00Z', Date.parse('2026-12-28T15:00:00Z')), '30'); assert.equal(pauseVorschlag('2026-12-28T06:00:00Z', Date.parse('2026-12-28T15:45:00Z')), '45'); assert.equal(pauseVorschlag('2026-12-28T06:00:00Z', Date.parse('2026-12-28T10:00:00Z')), '0')
})
test('Terminplan: je Person eine Angabe, auf den Zeitraum gekürzt und ohne Grund', () => {
  const l = [{ name: 'Sepp', von: '2026-12-20', bis: '2026-12-29' }, { name: 'Resi', von: '2026-12-31', bis: '2026-12-31' }, { name: 'Sepp', von: '2027-01-02', bis: '2027-01-02' }, { name: 'Alt', von: '2026-01-01', bis: '2026-01-05' }]
  assert.deepEqual(nichtDa(l, '2026-12-29', '2026-12-29'), [{ name: 'Sepp', wann: '' }])
  const w = nichtDa(l, '2026-12-28', '2027-01-03'); assert.deepEqual(w.map((x) => x.name), ['Sepp', 'Resi']); assert.match(w[0].wann, /^Mo.* – Di.*, Sa/)
  assert.equal(nichtDa(l, '2026-12-21', '2026-12-27')[0].wann, 'ganze Zeit')
})
test('Arbeitszeitgesetz: 10 Stunden, Pausen, Ruhezeit, geteilte Tage und Mitternacht', () => {
  const z = (kommen, gehen, pause_min = 0) => ({ kommen: `2026-12-${kommen}:00Z`, gehen: gehen && `2026-12-${gehen}:00Z`, pause_min }), pr = (...l) => Object.fromEntries(arbzgHinweise(l, (k) => k.slice(8, 10)))
  assert.deepEqual(pr(z('01T07:00', '01T16:00', 30), z('02T07:00', '02T13:00'), z('03T07:00', '03T17:45', 45)), {})          // 8,5 h, genau 6 h, genau 10 h
  assert.deepEqual(pr(z('01T07:00', '01T13:01')), { '01': ['Pause zu kurz, nötig sind 30 Minuten'] })
  assert.deepEqual(pr(z('01T07:00', '01T18:00', 30)), { '01': ['Mehr als 10 Stunden gearbeitet', 'Pause zu kurz, nötig sind 45 Minuten'] })
  assert.deepEqual(pr(z('01T07:00', '01T12:00'), z('01T12:30', '01T16:00')), {})                                                // Mittag ausgestempelt ist auch Pause
  assert.deepEqual(pr(z('01T07:00', '01T12:00'), z('01T12:10', '01T16:00')), { '01': ['Pause zu kurz, nötig sind 30 Minuten'] })   // unter 15 Minuten zählt nicht
  assert.deepEqual(pr(z('01T14:00', '01T21:00', 30), z('02T06:00', '02T11:00')), { '02': ['Weniger als 11 Stunden Ruhe davor'] })
  assert.deepEqual(pr(z('01T18:00', '01T23:55'), z('02T00:00', '02T05:30')), { '01': ['Mehr als 10 Stunden gearbeitet', 'Pause zu kurz, nötig sind 45 Minuten'] })
  assert.deepEqual(pr(z('01T07:00', null), z('02T07:00', '02T12:00')), {})
})
