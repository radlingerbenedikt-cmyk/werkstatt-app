import {test} from 'node:test'
import assert from 'node:assert/strict'
import {kapazitaet,montag} from '../src/lib/kapazitaet.js'
const daten=Array.from({length:7},(_,i)=>({geschlossen:i===6,plan_minuten:i===0?480:0,zahlen:{ist_minuten:60,verkaufte_minuten:30}}))
const firma=Object.fromEntries(['mo','di','mi','do','fr','sa','so'].map(d=>['arbeitszeit_'+d,6]))
test('Wochenwerte und Engpass',()=>{const k=kapazitaet(daten,firma);assert.equal(k.soll,2160);assert.equal(k.frei,1800);assert.equal(k.liste[0].engpass,true);assert.equal(k.produktivitaet,50)})
test('fehlende Planung nicht als null Stunden werten',()=>assert.equal(kapazitaet(daten,{}).soll,null))
test('Berliner Montag an Zeitumstellung',()=>assert.equal(montag(new Date('2026-03-29T23:00:00Z')),'2026-03-30'))
