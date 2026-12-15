import test from 'node:test'
import assert from 'node:assert/strict'
import { aktionKalkulation as calc } from '../src/lib/aktion-kalkulation.js'
const basis = {minuten:720,raster:30,plaetze:1,anzahl:20,preis:119,material:40,arbeit:25,ust:19,fixkosten:600}
test('Ölwechsel-Freitag',()=>{const k=calc(basis); assert.equal(k.kapazitaet,24);assert.equal(k.netto,2000);assert.equal(k.db,1200);assert.equal(k.rest,600);assert.equal(k.breakEven,10);assert.equal(k.proStunde,100)})
test('fehlende Kosten und ungültige Mengen',()=>{assert.equal(calc({...basis,material:''}),null);assert.equal(calc({...basis,anzahl:1.5}),null);assert.equal(calc({...basis,raster:0}),null)})
test('Bearbeitungszeit und Überbuchung',()=>{const k=calc({...basis,arbeit:40});assert.equal(k.kapazitaet,18);assert.equal(k.ueberbucht,true)})
test('kein positiver Deckungsbeitrag',()=>assert.equal(calc({...basis,material:100}).breakEven,null))
test('Kleinunternehmer und leere Buchung',()=>{const k=calc({...basis,ust:0,anzahl:0});assert.equal(k.netto,0);assert.equal(k.rest,-600)})
