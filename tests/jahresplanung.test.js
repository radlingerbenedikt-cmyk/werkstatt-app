import {test} from 'node:test'
import assert from 'node:assert/strict'
import {jahresplanung} from '../src/lib/jahresplanung.js'
const f={arbeitszeit_mo:8,arbeitszeit_di:8,arbeitszeit_mi:8,arbeitszeit_do:8,arbeitszeit_fr:8,arbeitszeit_sa:0,arbeitszeit_so:0,plan_arbeitswochen_jahr:44,plan_fixkosten_monat:4500,plan_unternehmer_stunde:35,plan_ueberschuss_monat:10000}
const s={ausfall:4,produktivitaet:80,rate:180,tilgung:10000,invest:5000}
test('Jahresrechnung trennt Kosten und Auszahlungen',()=>{const j=jahresplanung(f,s);assert.equal(j.produktiv,1280);assert.equal(j.roh,230400);assert.equal(j.kosten,110000);assert.equal(j.ergebnis,120400);assert.equal(j.rest,105400);assert.equal(j.zielabweichung,400)})
test('fehlende und unzulässige Eingaben',()=>{for(const x of [{rate:''},{ausfall:45},{produktivitaet:101},{tilgung:-1}])assert.equal(jahresplanung(f,{...s,...x}),null)})
test('keine produktiven Stunden',()=>{const j=jahresplanung(f,{...s,produktivitaet:0});assert.equal(j.mindest,null);assert.equal(j.ergebnis,-110000)})
