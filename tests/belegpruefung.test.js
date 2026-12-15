import {test} from 'node:test'
import assert from 'node:assert/strict'
import {belegZahl,pruefeBelegZeilen} from '../src/lib/belegpruefung.js'
test('fehlende und ungültige Werte bleiben unbekannt',()=>{for(const v of [null,'',false,-1,'1e2',Infinity]) assert.equal(belegZahl(v),null);assert.equal(belegZahl('0'),0)})
test('explizite Auswahl und Nullpreis',()=>{const z={bezeichnung:'Filter',menge:'2,5',ek_netto:0};assert.equal(pruefeBelegZeilen([z]).gueltig,false);assert.equal(pruefeBelegZeilen([{...z,uebernehmen:true}]).gueltig,true)})
test('fehlender Preis blockiert Übernahme',()=>{assert.equal(pruefeBelegZeilen([{bezeichnung:'Filter',menge:2,ek_netto:null,uebernehmen:true}]).gueltig,false)})
