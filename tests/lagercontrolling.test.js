import test from 'node:test'
import assert from 'node:assert/strict'
import { lagerAnalyse } from '../src/lib/lagercontrolling.js'
const jetzt=Date.parse('2026-12-01T00:00:00Z')
test('Kapitalbindung und ABC',()=>{const a=lagerAnalyse([{bestand:1,lagerwert_ek:80},{bestand:1,lagerwert_ek:15},{bestand:1,lagerwert_ek:5}],180,jetzt);assert.equal(a.gesamt,100);assert.deepEqual(a.artikel.map(x=>x.abc),['A','B','C'])})
test('Frischer Zugang verhindert Ladenhüterhinweis',()=>{const a=lagerAnalyse([{bestand:2,lagerwert_ek:10,letzter_verkauf:'2025-01-01',letzter_zugang:'2026-11-30'},{bestand:1,lagerwert_ek:20,letzter_zugang:'2025-01-01'},{bestand:1,lagerwert_ek:5}],180,jetzt);assert.equal(a.gebunden,20);assert.equal(a.artikel.filter(x=>x.unbekannt).length,1)})
test('Reichweite und Nullbestand',()=>{const a=lagerAnalyse([{bestand:10,lagerwert_ek:10,absatz_365:20},{bestand:0,lagerwert_ek:100}],30,jetzt);assert.equal(a.artikel.length,1);assert.equal(a.artikel[0].reichweite,182.5)})
