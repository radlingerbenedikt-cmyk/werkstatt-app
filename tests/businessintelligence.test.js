import test from 'node:test'
import assert from 'node:assert/strict'
import {biZeitraum,biVeraenderung} from '../src/lib/businessintelligence.js'
const r={monat:1,umsatz:1000,rohertrag:600,ohne_ek:0,verkaufte_minuten:300,ist_minuten:600}
test('BI Kennzahlen und gleicher Zeitraum',()=>{const a=biZeitraum([r,{...r,monat:2}],1,500);assert.equal(a.umsatz,1000);assert.equal(a.rate,60);assert.equal(a.quote,50);assert.equal(a.zielquote,120);assert.equal(a.marge,60)})
test('BI fehlende Kosten und Nullbasis',()=>{const a=biZeitraum([{...r,ohne_ek:1,ist_minuten:0}],1,500);assert.equal(a.roh,null);assert.equal(a.quote,null);assert.equal(a.zielquote,null);assert.equal(biVeraenderung(100,0),null);assert.equal(biVeraenderung(120,100),20)})
test('BI unvollständige und doppelte Monate',()=>{assert.equal(biZeitraum([r],2,500),null);assert.equal(biZeitraum([r,r],2,500),null);assert.equal(biZeitraum([r],0,500),null)})
