import test from 'node:test';import assert from 'node:assert/strict';import {investition} from '../src/lib/investition.js';
const s={anschaffung:10000,einrichtung:2000,umsatz:1500,variabel:300,fix:200,laufzeit:24,restwert:2000};
test('Kapitalrückfluss und Amortisation',()=>{const p=investition(s);assert.equal(p.kapital,12000);assert.equal(p.monat,1000);assert.equal(p.amortisation,12);assert.equal(p.saldo,14000)});
test('Negativer Rückfluss und Restwert',()=>{const p=investition({...s,umsatz:0});assert.equal(p.amortisation,null);assert.equal(p.saldo,-22000);assert.ok(Math.abs(p.mindestumsatz-916.6666666667)<1e-8)});
test('Ungültige Eingaben',()=>{for(const x of [{umsatz:''},{laufzeit:1.5},{anschaffung:-1},{laufzeit:601},{umsatz:Infinity}])assert.equal(investition({...s,...x}),null)});
