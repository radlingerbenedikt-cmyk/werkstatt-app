import test from 'node:test'
import assert from 'node:assert/strict'
import {regelValid,regelnLesen,regelPruefen,regelWerte} from '../src/lib/automatisierung.js'
const r={art:'rechnung',grenze:2,aktiv:true}
test('Regeln validieren und beschädigte Einstellungen abfangen',()=>{assert.equal(regelValid(r),true);assert.equal(regelValid({...r,grenze:0}),false);assert.equal(regelValid({...r,art:'toString'}),false);assert.deepEqual(regelnLesen({getItem:()=>'{x'},'k'),[])})
test('Schwellenwert, unbekannte Daten und deaktivierte Regeln',()=>{assert.equal(regelPruefen(r,{rechnung:2}).status,'treffer');assert.equal(regelPruefen(r,{rechnung:1}).status,'kein Treffer');assert.equal(regelPruefen(r,{}).status,'unbekannt');assert.equal(regelPruefen({...r,aktiv:false},{}).status,'inaktiv')})
test('Regelwerte zählen nur passende Fälle',()=>{const v=regelWerte({posten:[{offen:10,tage_ueberfaellig:1},{offen:0,tage_ueberfaellig:5}],material:[{fehlt:null},{fehlt:2}],aufgaben:[{art:'freigabe'}],retouren:[{status:'offen',frist:'2026-01-01'},{status:'gutgeschrieben',frist:'2026-01-01'}],heute:'2026-01-02'});assert.deepEqual(v,{rechnung:1,material:1,freigabe:1,abholung:0,termin:0,retoure:1})})
