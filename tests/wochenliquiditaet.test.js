import test from 'node:test'
import assert from 'node:assert/strict'
import {wochenliquiditaet,wochenDatum} from '../src/lib/wochenliquiditaet.js'
const leer=()=>Array.from({length:13},()=>({eingang:0,betrieb:0,steuer:0,tilgung:0,invest:0,entnahme:0}))
test('Engpass und Erholung',()=>{const w=leer();w[0].steuer=800;w[1].eingang=900;const r=wochenliquiditaet(1000,500,w);assert.equal(r.minimum,200);assert.equal(r.reservebedarf,300);assert.equal(r.ersteEngpasswoche,1);assert.equal(r.ende,1100)})
test('Centbeträge und Anfangsengpass',()=>{const w=leer();w[0].eingang=.1;w[1].eingang=.2;const r=wochenliquiditaet(0,1,w);assert.equal(r.ende,.3);assert.equal(r.ersteEngpasswoche,0);assert.equal(r.reservebedarf,1)})
test('Ungültige Eingaben',()=>{const w=leer();assert.equal(wochenliquiditaet('',0,w),null);w[0].invest=-1;assert.equal(wochenliquiditaet(0,0,w),null);assert.equal(wochenliquiditaet(0,0,[]),null)})
test('Kalender über Jahreswechsel und Sommerzeit',()=>{assert.equal(wochenDatum('2026-12-28',1),'2027-01-04');assert.equal(wochenDatum('2026-03-25',1),'2026-04-01');assert.equal(wochenDatum('2026-02-30',0),null)})
