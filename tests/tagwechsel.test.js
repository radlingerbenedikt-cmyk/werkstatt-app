import test from 'node:test'
import assert from 'node:assert/strict'
import { isoDatum } from '../src/lib/format.js'
import { kalenderwoche, montag, plusMonate, plusTage, tagStart, zeitraum } from '../src/lib/kalender.js'
import { anlaesse } from '../src/lib/durchsicht.js'
import { darfNeu } from '../src/useTagWechsel.js'

const iso = (d) => isoDatum(d), stunden = (a, b) => (b - a) / 3600000

test('Mitternacht zählt nach deutscher Zeit, Sommer wie Winter', () => {
  assert.equal(iso(new Date('2026-12-31T22:59:59Z')), '2026-12-31'); assert.equal(iso(new Date('2026-12-31T23:00:00Z')), '2027-01-01')
  assert.equal(iso(new Date('2026-06-30T21:59:59Z')), '2026-06-30'); assert.equal(iso(new Date('2026-06-30T22:00:00Z')), '2026-07-01')
})
test('Tage der Zeitumstellung haben 23 und 25 Stunden, der nächste Tag stimmt trotzdem', () => {
  for (const [tag, h, danach] of [['2026-03-29', 23, '2026-03-30'], ['2026-10-25', 25, '2026-10-26'], ['2026-10-24', 24, '2026-10-25']]) {
    const a = tagStart(new Date(`${tag}T12:00:00Z`)), b = plusTage(a, 1)
    assert.equal(stunden(a, b), h, tag); assert.equal(iso(b), danach); assert.equal(iso(plusTage(b, -1)), tag)
  }
  assert.equal(iso(plusTage(new Date('2026-10-25T22:30:00Z'), -1)), '2026-10-24')   // 25.10., 23:30 Uhr: gestern ist der 24.
  const w = zeitraum('woche', new Date('2026-10-25T12:00:00Z')); assert.equal(iso(w.von), '2026-10-19'); assert.equal(iso(w.bis), '2026-10-26')
})
test('Monatsende, Schaltjahr und Kalenderwochen am Jahreswechsel', () => {
  assert.equal(iso(plusMonate(new Date('2027-01-31T12:00:00Z'), 1)), '2027-02-01')
  assert.equal(iso(plusTage(new Date('2028-02-28T12:00:00Z'), 1)), '2028-02-29')
  for (const [t, kw] of [['2026-12-31', 53], ['2027-01-01', 53], ['2027-01-04', 1], ['2024-12-30', 1]]) assert.equal(kalenderwoche(new Date(`${t}T12:00:00Z`)), kw, t)
  assert.equal(iso(montag(new Date('2027-01-01T12:00:00Z'))), '2026-12-28')
})
test('HU: gilt bis zum Monatsende, erst im neuen Monat „war fällig“', () => {
  const grund = (jetzt) => anlaesse({ fz: { naechste_hu: '2026-11-30' }, jetzt: new Date(jetzt) }).find((x) => x.key === 'hu').grund
  assert.match(grund('2026-11-30T17:00:00Z'), /^HU fällig 11\/2026/); assert.match(grund('2026-11-30T23:30:00Z'), /^HU war 11\/2026 fällig/)
})
test('Neuer Tag: nur Übersichten in Ruhe werden neu aufgebaut', () => {
  const ok = { alt: '2026-10-24', neu: '2026-10-25', pfad: '/plan', getippt: false, ruhe: 60000, fenster: false }
  assert.equal(darfNeu(ok), true)
  for (const x of [{ neu: ok.alt }, { pfad: '/checkin' }, { pfad: '/auftraege/1' }, { suche: '?r=einstellungen' }, { getippt: true }, { ruhe: 5000 }, { fenster: true }]) assert.equal(darfNeu({ ...ok, ...x }), false, JSON.stringify(x))
})
