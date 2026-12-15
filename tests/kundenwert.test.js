import {test} from 'node:test'
import assert from 'node:assert/strict'
import {kundenwert} from '../src/lib/kundenwert.js'
const r={kunde_id:'a',rechnung_id:'1',kunde:'A',rechnungsdatum:'2026-01-01',auftrag_id:'x',erloes_netto:100,rohertrag:60,positionen_ohne_ek:0}
test('Kundenwert dedupliziert Rechnungen und Aufträge',()=>{const a=kundenwert([r,r,{...r,rechnung_id:'2'}],'2026-12-31');assert.equal(a.liste[0].umsatz,200);assert.equal(a.wiederkehr,0);assert.equal(a.liste[0].mittel,100)})
test('Wiederkehr und Inaktivität',()=>{const a=kundenwert([r,{...r,rechnung_id:'2',auftrag_id:'y'}],'2026-12-31');assert.equal(a.wiederkehr,100);assert.equal(a.inaktiv,1)})
test('Fehlende EK und zukünftige Rechnungen',()=>{const a=kundenwert([{...r,positionen_ohne_ek:1},{...r,rechnung_id:'2',rechnungsdatum:'2027-01-01'}],'2026-12-31');assert.equal(a.liste[0].rohertrag,null);assert.equal(a.ausgeschlossen,1)})
