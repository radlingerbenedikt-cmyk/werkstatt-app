import test from 'node:test'
import assert from 'node:assert/strict'
import { BEREICHE, NAV, menueFuer, reiterFuer } from '../src/lib/menue.js'
import { menueKurz, normalisieren } from '../src/lib/ordnung.js'

import { ROLLEN, rolleFuer } from '../src/lib/rollen.js'
import { untenFuer, untenStandard } from '../src/lib/menue.js'

const alles = () => true, leer = { z: 0, menue: null, seiten: {} }, sort = (l) => [...l].sort()
const seiten = (n) => n.flatMap((g) => g.links.flatMap((l) => l[4].map(([p]) => p)))
test('Übersichtliches Menü: fünf Bereiche, jede Seite genau einmal, keine geht verloren', () => {
  const n = menueFuer(alles, leer)
  assert.equal(n.length, 5); assert.ok(n.flatMap((g) => g.links).length <= 16)
  assert.deepEqual(sort(seiten(n)), sort(NAV.flatMap((g) => g.links.map(([p]) => p))))
  assert.deepEqual(sort(seiten(menueFuer(alles, { ...leer, ansicht: 'voll' }))), sort(seiten(n)))
  assert.equal(new Set(BEREICHE.flatMap(([, l]) => l.map(([, name]) => name))).size, 16)
})
test('Eigenes Menü bleibt, bis umgestellt wird; die Wahl wird gespeichert', () => {
  const eigen = { ...leer, menue: { gruppen: { '': ['/bank'] }, weg: ['/leihwagen'], unten: [] } }
  assert.equal(menueKurz(leer), true); assert.equal(menueKurz(eigen), false); assert.equal(menueKurz({ ...eigen, ansicht: 'kurz' }), true)
  assert.ok(!seiten(menueFuer(alles, { ...eigen, ansicht: 'kurz' })).includes('/leihwagen'))
  assert.equal(normalisieren({ ansicht: 'kurz' }).ansicht, 'kurz'); assert.ok(!('ansicht' in normalisieren({ ansicht: 'x' })))
})
test('Rechte: Gesperrtes fehlt im Menü und in den Reitern, der Punkt führt zur ersten erlaubten Seite', () => {
  const darf = (k) => !['bank', 'rechnungen', 'einkauf'].includes(k), n = menueFuer(darf, leer), punkt = (x) => n.flatMap((g) => g.links).find((l) => l[2] === x)
  assert.equal(punkt('Geld')[0], '/tagesabschluss'); assert.equal(punkt('Einkauf')[0], '/retouren')
  assert.deepEqual(reiterFuer(darf, leer, '/auftraege')[1].map(([, x]) => x), ['Alle', 'Angebote', 'Aufträge'])
  assert.equal(reiterFuer(darf, leer, '/retouren'), null)
})
test('Reiter: nur auf den Übersichten, nicht im einzelnen Auftrag; im ausführlichen Menü nur bei den Vorgängen', () => {
  assert.equal(reiterFuer(alles, leer, '/auftraege')[1].length, 5); assert.equal(reiterFuer(alles, leer, '/auftraege/5'), null); assert.equal(reiterFuer(alles, leer, '/'), null)
  assert.deepEqual(reiterFuer(alles, leer, '/halle')[1].map(([p]) => p), ['/halle', '/leitstand', '/mobil'])
  const voll = { ...leer, ansicht: 'voll' }; assert.equal(reiterFuer(alles, voll, '/halle'), null); assert.equal(reiterFuer(alles, voll, '/rechnungen')[1].length, 4)
})
test('Rollen: aus den Rechten, eigene Wahl geht vor, gesperrt wird dadurch nichts', () => {
  const mit = (...r) => (k) => !k || r.includes(k)
  assert.deepEqual([alles, mit('rechnungen', 'bank'), mit('rechnungen', 'einkauf'), mit()].map((d) => rolleFuer(d, leer)), ['chef', 'buero', 'annahme', 'werkstatt'])
  assert.equal(rolleFuer(alles, { ...leer, rolle: 'werkstatt' }), 'werkstatt'); assert.equal(rolleFuer(alles, { ...leer, rolle: 'constructor' }), 'chef'); assert.equal(normalisieren({ rolle: 'buero' }).rolle, 'buero')
  for (const r of Object.keys(ROLLEN)) {
    const s = { ...leer, rolle: r }; assert.deepEqual(sort(seiten(menueFuer(alles, s))), sort(seiten(menueFuer(alles, leer))), r)
    assert.equal(untenFuer(alles, null, untenStandard(alles, s)).length, 4, r)
  }
  assert.ok(untenFuer(mit(), null, untenStandard(mit(), { ...leer, rolle: 'buero' })).every(([p]) => !['/rechnungen', '/bank'].includes(p)))
  assert.equal(untenStandard(alles, { ...leer, ansicht: 'voll', rolle: 'werkstatt' }), undefined)
})
