import test from 'node:test'
import assert from 'node:assert/strict'
import { lagerFilter, lagerMenge, lagerPlaetze, lagerZahlen } from '../src/lib/lager.js'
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
test('Lagermenge: Inventur rechnet gegen den Bestand von jetzt, Abgänge sind immer minus', () => {
  assert.equal(lagerMenge('inventur', 6, 7), -1); assert.equal(lagerMenge('inventur', 0.3, 0.1), 0.2); assert.equal(lagerMenge('inventur', 0, 4), -4)
  assert.equal(lagerMenge('korrektur', -2, 0), -2); assert.equal(lagerMenge('eigenverbrauch', 3, 0), -3); assert.equal(lagerMenge('retoure_lieferant', -3, 0), -3)
  assert.throws(() => lagerMenge('inventur', -1, 5), /unter 0/); assert.throws(() => lagerMenge('inventur', 5, 5), /stimmt schon/); assert.throws(() => lagerMenge('korrektur', 0, 5), /Keine/); assert.throws(() => lagerMenge('korrektur', null, 5), /Menge/)
})
