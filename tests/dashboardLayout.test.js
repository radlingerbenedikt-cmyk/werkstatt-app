import test from 'node:test'
import assert from 'node:assert/strict'
import { MODULES, PRESETS, artVon, ausAlt, bausteine, lesen, neueAnsicht, neueNotiz, normalisieren, schieben, setzen, standardStand, vorlage } from '../src/lib/dashboardLayout.js'
import { seite } from '../src/lib/ziehen.js'

const ids = (l) => l.map((x) => x.id)
test('Vorlagen enthalten nur bekannte Bausteine, jeden einmal', () => {
  for (const [n, [, l]] of Object.entries(PRESETS)) { assert.ok(l.every((id) => Object.hasOwn(MODULES, id)), n); assert.deepEqual(ids(bausteine(vorlage(n))), l) }
})
test('Unbekanntes, Doppeltes und falsche Größen fliegen raus', () => {
  assert.deepEqual(bausteine([{ id: 'tag', g: 99 }, { id: 'tag' }, { id: '__proto__' }, null, { id: 'notiz' }, { id: 'hu', g: '3' }, { id: 'kz_op', g: '3' }, { id: 'notiz-1', t: 'x'.repeat(3000) }]).map((x) => [x.id, x.g, x.t?.length]), [['tag', 12, undefined], ['hu', 6, undefined], ['kz_op', 3, undefined], ['notiz-1', 6, 2000]])
  assert.equal(artVon('constructor'), null)
  assert.deepEqual(normalisieren({ ansichten: 'x' }), standardStand())
  assert.equal(normalisieren({ aktiv: 'a9', ansichten: [{ id: 'a2', name: 'B', b: [] }] }).aktiv, 'a2')
})
test('Bisherige Anordnung bleibt erhalten', () => {
  assert.deepEqual(ids(ausAlt(['hu', 'tag', 'bad']).ansichten[0].b), ['schnell', 'heute', 'hu', 'tag'])
  const sp = (o) => ({ getItem: (k) => o[k] ?? null })
  assert.deepEqual(ids(lesen(sp({ alt: '["hu"]' }), 'neu', 'alt').ansichten[0].b), ['schnell', 'heute', 'hu'])
  assert.deepEqual(lesen(sp({ neu: '{kaputt', alt: null }), 'neu', 'alt'), standardStand())
  assert.deepEqual(lesen({ getItem: () => { throw Error() } }, 'a', 'b'), standardStand())
})
test('Ziehen: neu einfügen, verschieben, ans Ende', () => {
  const l = bausteine([{ id: 'tag' }, { id: 'hu' }, { id: 'lager' }])
  assert.deepEqual(ids(setzen(l, 'trend', 'hu')), ['tag', 'trend', 'hu', 'lager'])
  assert.deepEqual(ids(setzen(l, 'tag', 'lager', true)), ['hu', 'lager', 'tag'])
  assert.deepEqual(ids(setzen(l, 'tag', null)), ['hu', 'lager', 'tag'])
  assert.equal(setzen(l, 'tag', 'tag'), l)
  assert.equal(setzen(l, 'bad', 'hu'), l)
  assert.deepEqual(ids(schieben(l, 'hu', -1)), ['hu', 'tag', 'lager'])
  assert.equal(schieben(l, 'tag', -1), l)
})
test('Ansichten und Notizen bekommen freie Nummern', () => {
  const s = neueAnsicht(standardStand(), 'Büro', 'buero')
  assert.deepEqual([s.aktiv, s.ansichten.length, s.ansichten[1].name], ['a2', 2, 'Büro'])
  assert.equal(neueNotiz([{ id: 'notiz-1' }]), 'notiz-2')
})
test('Einfügestelle: schmale Karte links/rechts, breite oben/unten', () => {
  assert.equal(seite({ left: 0, top: 0, width: 100, height: 100 }, 80, 10, 400), true)
  assert.equal(seite({ left: 0, top: 0, width: 400, height: 100 }, 380, 10, 400), false)
})
