import test from 'node:test'
import assert from 'node:assert/strict'
import { liquiditaet } from '../src/lib/liquiditaet.js'
const monate=()=>Array.from({length:12},()=>({eingang:0,betrieb:0,steuer:0,tilgung:0,invest:0,entnahme:0}))
test('saisonaler Engpass trotz positivem Jahresende',()=>{const m=monate();m[0].betrieb=2000;m[3].eingang=5000;const l=liquiditaet(1000,500,m);assert.equal(l.minimum,-1000);assert.equal(l.reservebedarf,1500);assert.equal(l.ende,4000)})
test('alle Auszahlungen und Cent-Rundung',()=>{const m=monate();Object.assign(m[0],{eingang:100.11,betrieb:10.01,steuer:20.02,tilgung:5,invest:30,entnahme:10});assert.equal(liquiditaet(0,0,m).ende,25.08)})
test('fehlende und negative Eingaben ablehnen',()=>{const m=monate();assert.equal(liquiditaet('',0,m),null);m[0].steuer=-1;assert.equal(liquiditaet(0,0,m),null)})
