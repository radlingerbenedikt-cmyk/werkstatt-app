import test from 'node:test'
import assert from 'node:assert/strict'
import {leistungswert} from '../src/lib/leistungswert.js'
const r={rechnung_id:'1',auftrag_id:'a',kundenwunsch:'Ölwechsel',erloes_netto:100,material_ek:40,rohertrag:60,positionen_ohne_ek:0,ist_minuten:30}
test('Mehrere Rechnungen pro Auftrag zählen Zeit nur einmal',()=>{const g=leistungswert([r,{...r,rechnung_id:'2'},r]).liste[0];assert.equal(g.n,1);assert.equal(g.belege,2);assert.equal(g.stundenertrag,240)})
test('Fehlende EK verhindern vollständigen Rohertrag',()=>{const g=leistungswert([r,{...r,rechnung_id:'2',auftrag_id:'b',positionen_ohne_ek:1}]).liste[0];assert.equal(g.rohertrag,null);assert.equal(g.vergleichN,1);assert.equal(g.stundenertrag,120)})
test('Widersprüchliche Zeit und fehlende Auftragszuordnung verhindern Stundenrate',()=>{assert.equal(leistungswert([r,{...r,rechnung_id:'2',ist_minuten:60}]).liste[0].stundenertrag,null);assert.equal(leistungswert([{...r,auftrag_id:null}]).liste[0].stundenertrag,null)})
