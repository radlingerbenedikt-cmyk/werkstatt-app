import test from 'node:test'
import assert from 'node:assert/strict'
import {monatsbericht} from '../src/lib/monatsbericht.js'
const row=(monat,umsatz=1000,ohne_ek=0)=>({monat,umsatz,ohne_ek,rohertrag:600,verkaufte_minuten:60,ist_minuten:120})
test('Monatsbericht vergleicht auch Jahreswechsel',()=>{const r=monatsbericht([row(1)],[row(12,800)],1,12,700,500);assert.equal(r.umsatzDelta,200);assert.equal(r.saldo,100);assert.equal(r.abweichung,-100);assert.equal(r.quote,50)})
test('fehlende EK unterdrücken Ertragswerte',()=>{const r=monatsbericht([row(1,1000,1)],[],1,12,700,500);assert.equal(r.roh,null);assert.equal(r.saldo,null);assert.equal(r.rohDelta,null);assert.ok(r.hinweise.length)})
test('doppelte Monate und fehlende Planwerte',()=>{assert.equal(monatsbericht([row(1),row(1)],[],1,12,0,0),null);const r=monatsbericht([row(1)],[],1,12,null,null);assert.equal(r.saldo,null);assert.equal(r.abweichung,null)})
