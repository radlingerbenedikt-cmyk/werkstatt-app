import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fehltAufRechnung, pruefeRechnung } from '../src/lib/plausi.js'

const p = (bezeichnung, menge, artikel_id = null) => ({ bezeichnung, menge, artikel_id, einzelpreis_netto: 10, pos: 1 })
const lies = (d) => readFileSync(new URL(`../src/${d}`, import.meta.url), 'utf8')

test('nach dem Entwurf dazugekommene und erhöhte Positionen fallen auf', () => {
  assert.deepEqual(fehltAufRechnung([p('Öl', 5, 'a'), p('Filter', 1, 'b'), p('Arbeit', 1)], [p('Öl', 4.5, 'a'), p('arbeit ', 1)]),
    [{ name: 'Öl', menge: 0.5, teilweise: true }, { name: 'Filter', menge: 1, teilweise: false }])
  const h = pruefeRechnung({ pos: [p('Arbeit', 1)], auftragPos: [p('Arbeit', 1), p('Bremse', 2, 'x')] })
  assert.ok(h.some((x) => x.stufe === 'warn' && /Bremse/.test(x.text)))
})
test('gleich, umbenannt mit Artikel, aufgeteilt oder zusätzlich auf der Rechnung: kein Hinweis', () => {
  assert.deepEqual(fehltAufRechnung([p('Öl', 5, 'a')], [p('Motoröl 5W30', 2, 'a'), p('Motoröl', 3, 'a'), p('Extra', 1)]), [])
  assert.deepEqual(fehltAufRechnung([p('x', 0.3, 'a')], [p('x', 0.1, 'a'), p('x', 0.2, 'a')]), [])
  assert.deepEqual(pruefeRechnung({ rechnung: { typ: 'storno' }, auftragPos: [p('x', 1)] }), [])
})
test('Mengen, Notizen und Tausch rechnet die Datenbank, nicht die App', () => {
  for (const d of ['Positionen.jsx', 'pages/Halle.jsx', 'pages/Wareneingang.jsx']) { assert.doesNotMatch(lies(d), /gleich\.menge/); assert.match(lies(d), /menge_plus/) }
  assert.doesNotMatch(lies('Positionen.jsx'), /9999/)
  for (const d of ['lib/offline-jobs.js', 'lib/checkin.js']) { assert.doesNotMatch(lies(d), /update\(\{ interne_notiz/); assert.match(lies(d), /auftrag_notiz/) }
  assert.doesNotMatch(lies('pages/HuAbrechnung.jsx'), /from\('(hu_pruefung|auftragsposition|wareneingang)'\)\s*\.insert/)
})
test('Bestellung wird vor dem Versand belegt', () => {
  const s = lies('pages/Bestellungen.jsx')
  assert.match(s, /\.eq\('status', 'entwurf'\)\.select\('id'\)/)
  assert.ok(s.indexOf("eq('status', 'entwurf').select('id')") < s.indexOf('await mailSenden('))
})
