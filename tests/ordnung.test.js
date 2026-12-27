import test from 'node:test'
import assert from 'node:assert/strict'
import { anwenden, menueOrdnen, merkbar, normalisieren, schritt, versetzen } from '../src/lib/ordnung.js'
import { NAV, navFuer, untenFuer } from '../src/lib/menue.js'

const S = [{ id: 'a', name: 'A', g: 6 }, { id: 'b', name: 'B', g: 12 }, { id: 'c', name: 'C', g: 12, fest: true }, { id: 'd', name: 'D', g: 12 }], ids = (l) => l.map((x) => x.id).join('')
test('Eigene Reihenfolge: Neues nach dem Update hinter seinem Vorgänger, Weggefallenes weg, Festes bleibt sichtbar', () => {
  assert.equal(ids(anwenden(S, null)), 'abcd')
  assert.equal(ids(anwenden(S, [{ id: 'c' }, { id: 'x' }, { id: 'a' }])), 'cdab')
  const l = anwenden(S, [{ id: 'b', weg: true, g: 6 }, { id: 'c', weg: true }]); assert.equal(l.find((x) => x.id === 'b').weg, true); assert.equal(l.find((x) => x.id === 'b').g, 6); assert.equal(l.find((x) => x.id === 'c').weg, false)
  assert.equal(new Set(anwenden(S, [{ id: 'd' }]).map((x) => x.id)).size, 4)
})
test('Verschieben, Pfeile überspringen Ausgeblendetes', () => {
  const l = anwenden(S, null); assert.equal(ids(versetzen(l, 'd', 'a')), 'dabc'); assert.equal(ids(versetzen(l, 'a', 'c', true)), 'bcad'); assert.equal(ids(versetzen(l, 'a', null)), 'bcda'); assert.equal(versetzen(l, 'z', 'a'), l)
  const m = l.map((x) => (x.id === 'b' ? { ...x, weg: true } : x)); assert.equal(ids(schritt(m, 'c', -1)), 'cabd'); assert.equal(schritt(m, 'a', -1), m); assert.equal(schritt(m, 'd', 1), m)
  assert.deepEqual(merkbar(m)[1], { id: 'b', g: 12, weg: true })
})
test('Beschädigtes wird bereinigt', () => {
  for (const x of [null, 5, 'x', [], { seiten: [1], menue: 'x' }, { seiten: { a: [null, { id: 5 }, { id: 'q' }, { id: 'q' }] }, menue: { gruppen: { K: ['/a', '/a', 3] }, unten: 'x' } }]) assert.doesNotThrow(() => normalisieren(x))
  assert.deepEqual(normalisieren({ seiten: { a: [null, { id: 'q', g: 99 }, { id: 'q' }] } }).seiten, { a: [{ id: 'q' }] })
})
test('Menü: Gruppen, Ausblenden, Rechte und Leiste unten', () => {
  const alle = (n) => n.flatMap((g) => g.links.map(([p]) => p)), voll = alle(NAV)
  assert.equal(menueOrdnen(NAV, null), NAV)
  const n = menueOrdnen(NAV, { gruppen: { '': ['/bank', '/stempeluhr'], Kunden: ['/gibtsnicht'] }, weg: ['/leihwagen', '/einstellungen', '/'], unten: [] })
  assert.deepEqual(n[0].links.slice(0, 2).map(([p]) => p), ['/bank', '/stempeluhr']); assert.ok(!alle(n).includes('/leihwagen')); assert.ok(alle(n).includes('/einstellungen') && alle(n).includes('/')); assert.equal(alle(n).length, voll.length - 1)
  assert.ok(!alle(navFuer((r) => r !== 'bank', { gruppen: { '': ['/bank'] }, weg: [], unten: [] })).includes('/bank'))
  assert.deepEqual(untenFuer(() => true, null).map(([p]) => p), ['/', '/halle', '/plan', '/rechnungen'])
  assert.deepEqual(untenFuer((r) => !r, { unten: ['/bank', '/chat', '/rechnungen', '/'] }).map(([p]) => p), ['/stempeluhr', '/chat', '/'])
})
