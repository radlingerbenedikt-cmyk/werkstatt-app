import { test } from 'node:test'
import assert from 'node:assert/strict'
import { huStatus, portalGarage } from '../src/lib/portalgarage.js'
test('HU bleibt bis Monatsende fällig', () => { assert.equal(huStatus('2026-12-01','2026-12-31'),'bald'); assert.equal(huStatus('2026-12-01','2027-01-01'),'ueberfaellig') })
test('HU Jahreswechsel und fehlende Daten', () => { assert.equal(huStatus('2027-02-01','2026-12-01'),'bald'); assert.equal(huStatus('2027-03-01','2026-12-01'),'spaeter'); assert.equal(huStatus('2026-13-01','2026-12-01'),'unbekannt') })
test('Garage zeigt Nullkilometer und keine erfundenen Daten', () => { const a=portalGarage([{km_stand:0},{km_stand:null},{km_stand:-1}], '2026-12-01'); assert.deepEqual(a.map(f=>f.km),[0,null,null]); assert.equal(a[0].huMonat,null); assert.deepEqual(portalGarage(null),[]) })
