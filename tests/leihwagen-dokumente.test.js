import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { amTag, ausgabeHinweise, fahrerZu, istFrei, zustand } from '../src/lib/leihwagen.js'
import { dokumentDaten, fuelle, LUECKE, PLATZHALTER, vorlagenFuer } from '../src/lib/dokumente.js'

const T = (s) => new Date(s)
const v = (o) => ({ leihwagen_id: 'w', status: 'reserviert', von: '2026-05-10T08:00:00Z', bis: '2026-05-12T16:00:00Z', ...o })

test('Leihwagen: überfälliger Wagen bleibt belegt', () => {
  const x = v({ status: 'ausgegeben', ausgabe_am: '2026-05-10T08:00:00Z' }), jetzt = T('2026-05-14T09:00:00Z')
  assert.equal(zustand('w', [x], jetzt).art, 'ueberfaellig')
  assert.equal(istFrei('w', [x], T('2026-05-13T08:00:00Z'), T('2026-05-13T12:00:00Z'), jetzt), false)
  assert.equal(istFrei('w', [x], T('2026-05-15T08:00:00Z'), T('2026-05-16T12:00:00Z'), jetzt), true)
  assert.equal(istFrei('w', [v()], T('2026-05-12T16:00:00Z'), T('2026-05-13T12:00:00Z'), T('2026-05-01T00:00:00Z')), true, 'direkt anschließend geht')
  assert.equal(zustand('w', [v()], T('2026-05-01T00:00:00Z')).art, 'frei')
})
test('Leihwagen: Kalender und Fahrerauskunft', () => {
  const x = v({ status: 'zurueck', ausgabe_am: '2026-05-10T09:00:00Z', rueckgabe_am: '2026-05-11T10:00:00Z' })
  assert.equal(amTag([x], 'w', T('2026-05-11T00:00:00Z')).length, 1)
  assert.equal(amTag([x], 'w', T('2026-05-12T00:00:00Z')).length, 0)
  assert.equal(fahrerZu([x], 'w', T('2026-05-10T12:00:00Z')), x)
  assert.equal(fahrerZu([x], 'w', T('2026-05-10T08:30:00Z')), null, 'vor der tatsächlichen Ausgabe')
})
test('Leihwagen: Warnungen vor der Ausgabe', () => {
  const h = ausgabeHinweise({ vermietfahrzeug: false, naechste_hu: '2026-05-11' }, v({ art: 'miete', fahrer_geburtsdatum: '2010-01-01' }), T('2026-05-10T00:00:00Z'))
  assert.equal(h.length, 4)
  assert.equal(ausgabeHinweise({ vermietfahrzeug: true, versicherung: 'x', naechste_hu: '2027-01-01' }, v({ art: 'miete' })).length, 0)
})
test('Dokumente: Platzhalter füllen, Lücken melden', () => {
  const d = dokumentDaten({ firma: { name: 'W' }, kunde: { anzeigename: 'K {{iban}}' }, unfall: { unfall_am: '2026-05-10', selbstbeteiligung: 0 } })
  const r = fuelle('{{kunde}} {{ unfall_datum }} {{schadennummer}} {{quatsch}} {{selbstbeteiligung}}', d)
  assert.match(r.text, /^K \{\{iban\}\} 10\.5\.2026/, 'Kundendaten werden nicht noch einmal ersetzt')
  assert.ok(r.text.includes(LUECKE) && r.text.includes('0,00'))
  assert.deepEqual(r.fehlt, ['Schadennummer', 'unbekannter Platzhalter „quatsch“'])
})
test('Dokumente: Vorlagen der Migration nutzen nur bekannte Platzhalter, Abtretung nur bei Haftpflicht', () => {
  const sql = fs.readFileSync(new URL('../supabase/migrations/060_leihwagen_dokumente.sql', import.meta.url), 'utf8')
  for (const [, k] of sql.matchAll(/\{\{([^}]+)\}\}/g)) assert.ok(k in PLATZHALTER, k)
  const vs = ['abtretung', 'zahlungsanweisung_kasko', 'datenweitergabe'].map((id) => ({ id, bereich: 'unfall', aktiv: true }))
  assert.deepEqual(vorlagenFuer(vs, 'haftpflicht').map((x) => x.id), ['abtretung', 'datenweitergabe'])
  assert.deepEqual(vorlagenFuer(vs, 'vollkasko').map((x) => x.id), ['zahlungsanweisung_kasko', 'datenweitergabe'])
})
