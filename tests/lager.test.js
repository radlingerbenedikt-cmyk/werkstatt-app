import test from 'node:test'
import assert from 'node:assert/strict'
import { lagerFilter, lagerPlaetze, lagerZahlen } from '../src/lib/lager.js'
import { NAV } from '../src/lib/menue.js'

test('Lager: Filter und Plätze', () => {
  const l = [{ id: 1, bestand: 5, lagerplatz: 'A10' }, { id: 2, bestand: 0, lagerplatz: 'A2', nachbestellen: true }, { id: 3, bestand: 2, lagerplatz: ' ' }, { id: 4, bestand: -1, lagerplatz: 'A2 ' }]
  assert.deepEqual(lagerZahlen(l), { alle: 4, nachbestellen: 1, leer: 1, ohneplatz: 1, minus: 1 }); assert.deepEqual(lagerFilter(l, 'ohneplatz').map((x) => x.id), [3]); assert.equal(lagerFilter(l, 'quatsch').length, 4)
  assert.deepEqual(lagerPlaetze(l), ['A2', 'A10'])
})
test('Menü: Lager und Wareneingang in getrennten Gruppen, jede Seite genau einmal', () => {
  const von = (p) => NAV.find((g) => g.links.some(([x]) => x === p)).gruppe, alle = NAV.flatMap((g) => g.links.map(([p]) => p))
  assert.equal(von('/lager'), 'Lager'); assert.equal(von('/wareneingang'), 'Einkauf'); assert.equal(new Set(alle).size, alle.length)
})
