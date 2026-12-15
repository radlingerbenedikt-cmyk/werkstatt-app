import {test} from 'node:test'
import assert from 'node:assert/strict'
import {unternehmer} from '../src/lib/unternehmer.js'
const f={arbeitszeit_mo:8,arbeitszeit_di:8,arbeitszeit_mi:8,arbeitszeit_do:8,arbeitszeit_fr:8,arbeitszeit_sa:0,arbeitszeit_so:0,plan_arbeitswochen_jahr:48,plan_fixkosten_monat:4500,plan_unternehmer_stunde:35,plan_ueberschuss_monat:1900,stundensatz_netto:120}
const k={liste:[{zahlen:{rohertrag:1000,ohne_ek:0}}],ist:600,frei:120}
test('Monatsplanung und Wochenrate',()=>{const u=unternehmer(f,k);assert.equal(u.monat,160);assert.equal(u.kosten,10100);assert.equal(u.bedarf,12000);assert.equal(u.zielrate,75);assert.equal(u.rate,100);assert.equal(u.potenzial,240)})
test('fehlende Kosten und Einkaufspreise',()=>{const u=unternehmer({...f,plan_fixkosten_monat:null},{...k,liste:[{zahlen:{rohertrag:1000,ohne_ek:1}}]});assert.equal(u.kosten,null);assert.equal(u.rate,null);assert.equal(u.prognose,null)})
test('keine Stunden',()=>{const u=unternehmer(f,{...k,ist:0,frei:null});assert.equal(u.rate,null);assert.equal(u.potenzial,null)})
