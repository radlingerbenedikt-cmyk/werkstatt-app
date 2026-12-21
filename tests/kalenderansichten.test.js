import test from 'node:test'
import assert from 'node:assert/strict'
import { isoDatum, lokalInput } from '../src/lib/format.js'
import { auslastung, blaettern, eintraegeJeTag, feiertag, kalenderwoche, plusTage, tagStart, zeitraum } from '../src/lib/kalender.js'
const t = (iso) => tagStart(`${iso}T12:00:00Z`)
const spanne = (a, iso) => { const z = zeitraum(a, t(iso)); return [isoDatum(z.von), isoDatum(z.bis)] }

test('Zeiträume der Ansichten, auch über Jahres- und Sommerzeitwechsel', () => {
  assert.deepEqual(spanne('tag', '2026-12-31'), ['2026-12-31', '2027-01-01'])
  assert.deepEqual(spanne('woche', '2026-12-27'), ['2026-12-21', '2026-12-28'])   // Sonntag gehört zur Woche davor
  assert.deepEqual(spanne('monat', '2026-12-21'), ['2026-11-30', '2027-01-04'])
  assert.deepEqual(spanne('monat', '2027-02-10'), ['2027-02-01', '2027-03-01'])   // genau vier Wochen
  assert.deepEqual(spanne('agenda', '2027-03-20'), ['2027-03-20', '2027-04-03'])
  assert.equal(lokalInput(zeitraum('monat', t('2027-03-15')).bis).slice(11, 16), '00:00')
})
test('Blättern: Monat bleibt im Raster, vom 31. wird kein Monat übersprungen', () => {
  assert.equal(isoDatum(blaettern('monat', t('2027-01-31'), 1)), '2027-02-01')
  assert.equal(isoDatum(blaettern('monat', t('2027-01-31'), -1)), '2026-12-01')
  assert.equal(isoDatum(blaettern('woche', t('2026-12-28'), 1)), '2027-01-04')
  assert.equal(isoDatum(blaettern('tag', t('2027-03-28'), 1)), '2027-03-29')
})
test('Kalenderwochen am Jahreswechsel', () => {
  for (const [d, kw] of [['2026-12-31', 53], ['2027-01-03', 53], ['2027-01-04', 1], ['2025-12-29', 1], ['2026-06-15', 25]]) assert.equal(kalenderwoche(t(d)), kw, d)
})
test('Bewegliche und feste Feiertage', () => {
  for (const [d, n] of [['2026-04-03', 'Karfreitag'], ['2026-04-06', 'Ostermontag'], ['2026-05-14', 'Christi Himmelfahrt'], ['2026-05-25', 'Pfingstmontag'], ['2026-06-04', 'Fronleichnam'],
    ['2027-03-26', 'Karfreitag'], ['2027-03-29', 'Ostermontag'], ['2024-03-29', 'Karfreitag'], ['2026-12-25', '1. Weihnachtstag'], ['2026-12-24', '']]) assert.equal(feiertag(t(d)), n, d)
})
test('Einträge: alle Arten, sortiert, nur im Zeitraum, Tagesgrenze in Berlin', () => {
  const { von, bis } = zeitraum('woche', t('2026-12-21'))
  const e = eintraegeJeTag({
    auftraege: [{ id: 1, termin: '2026-12-21T09:00:00Z', fahrzeug: { kennzeichen: 'A' } }, { id: 2, termin: '2026-12-21T23:30:00Z', kunde: { anzeigename: 'B' } }, { id: 3, termin: '2026-12-28T09:00:00Z' }, { id: 4, termin: null }],
    anfragen: [{ id: 5, start: '2026-12-21T07:00:00Z', name: 'C', leistung: 'Öl' }],
    leih: [{ id: 6, status: 'ausgegeben', von: '2026-12-21T07:00:00Z', bis: '2026-12-22T10:00:00Z', verlaengert_bis: '2026-12-23T10:00:00Z' }, { id: 7, status: 'zurueck', von: '2026-12-21T07:00:00Z', bis: '2026-12-22T10:00:00Z' }],
    abholungen: [{ id: 8, abholung: '2026-12-21T15:00:00Z', auftragsnr: 'AU' }],
  }, von, bis)
  assert.deepEqual(Object.fromEntries(Object.entries(e).map(([k, l]) => [k, l.map((x) => x.schluessel)])),
    { '2026-12-21': ['anfrage-5', 'termin-1', 'abholung-8'], '2026-12-22': ['termin-2'], '2026-12-23': ['rueckgabe-6'] })
})
test('Auslastung: geschlossen, Feiertag, gedeckelt', () => {
  const z = { 1: ['08:00', '18:00'] }, a = [{ termin: '2026-12-21T09:00:00Z', dauer_min: 300 }]
  assert.equal(auslastung(a, t('2026-12-21'), z, 2), 25); assert.equal(auslastung(a, t('2026-12-21'), z, 0), 0)
  assert.equal(auslastung(a, t('2026-12-22'), z, 2), null); assert.equal(auslastung([], t('2026-04-06'), z, 2), null)
  assert.equal(auslastung([{ ...a[0], dauer_min: 9999 }], t('2026-12-21'), z, 1), 100)
  assert.equal(isoDatum(plusTage(t('2026-12-21'), 1)), '2026-12-22')
})
