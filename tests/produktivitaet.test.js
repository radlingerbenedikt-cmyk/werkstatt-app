import test from 'node:test'
import assert from 'node:assert/strict'
import {produktivitaet as p} from '../src/lib/produktivitaet.js'
test('Produktivität trennt Anwesenheit, Auftrag und Verkauf',()=>{const a=p({ist_minuten:4800,verkaufte_minuten:5400},10800,100,120);assert.equal(a.auslastung,80);assert.equal(a.verkaufsquote,90);assert.equal(a.effizienz,112.5);assert.equal(a.effektiv,135);assert.equal(a.jeAnwesenheit,108);assert.equal(a.potenzial,2400)})
test('Fehlende und negative Werte bleiben unbekannt',()=>{const a=p({ist_minuten:0,verkaufte_minuten:-60},-120,'',120);assert.equal(a.anwesenheit,null);assert.equal(a.verkauft,null);assert.equal(a.effektiv,null);assert.equal(a.potenzial,null)})
test('Unplausible Anwesenheit verhindert Kapazitätsszenario',()=>{const a=p({ist_minuten:600,verkaufte_minuten:720},1440,8,120);assert.equal(a.plausibel,false);assert.equal(a.frei,null);assert.equal(a.potenzial,null);assert.equal(a.auslastung,null)})
