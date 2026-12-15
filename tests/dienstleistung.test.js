import test from 'node:test'
import assert from 'node:assert/strict'
import { dienstleistung } from '../src/lib/dienstleistung.js'
import { rentabilitaet } from '../src/lib/rentabilitaet.js'
const r={auftrag_id:'a',kundenwunsch:'Ölwechsel',erloes_netto:200,material_ek:50,rohertrag:150,ist_minuten:120,positionen_ohne_ek:0}
test('Dienstleistung erkennt gemischte und unbekannte Aufträge',()=>{assert.equal(dienstleistung('Ölwechsel und Bremsen'),'Gemischt');assert.equal(dienstleistung(null),'Nicht zugeordnet');assert.equal(dienstleistung('Reifen montieren'),'Reifenservice')})
test('Dienstleistungsgruppe gewichtet Zeit und Material',()=>{const g=rentabilitaet([r,{...r,auftrag_id:'b',ist_minuten:60,rohertrag:60}], 'dienstleistung')[0];assert.equal(g.stundenertrag,70);assert.equal(g.material,100)})
test('Keine Rangrate für gemischte oder unvollständige Aufträge',()=>{for(const x of [{kundenwunsch:'Ölwechsel und Bremsen'},{kundenwunsch:''},{positionen_ohne_ek:null}])assert.equal(rentabilitaet([{...r,...x}],'dienstleistung')[0].stundenertrag,null)})
