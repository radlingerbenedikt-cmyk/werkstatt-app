import test from 'node:test';import assert from 'node:assert/strict';import {preisstrategie} from '../src/lib/preisstrategie.js';
const s={stunden:100,auslastung:80,fix:4000,lohn:40,ziel:4000,teile:2000,satz:125,rabatt:0,ust:19};
test('Zielrate und Überschuss',()=>{const p=preisstrategie(s);assert.equal(p.zielsatz,125);assert.equal(p.ergebnis,4000);assert.equal(p.bedarfQuote,80)});
test('Rabatt und Kapazitätsgrenze',()=>{const p=preisstrategie({...s,rabatt:25});assert.ok(p.bedarfQuote>100);assert.ok(Math.abs(p.zielsatz-125/.75)<1e-8)});
test('Ungültige Eingaben und Nullsatz',()=>{assert.equal(preisstrategie({...s,teile:''}),null);assert.equal(preisstrategie({...s,auslastung:0}),null);assert.equal(preisstrategie({...s,satz:0}).bedarf,null)});
