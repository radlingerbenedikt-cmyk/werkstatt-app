import test from 'node:test'
import assert from 'node:assert/strict'
import {pruefeEintrag,konflikte,kostenanteil,freigabeEntwurf} from '../src/lib/standort.js'
const a={art:'Hebebühne',betrieb:'Eigener Betrieb',ressource:'Bühne 1',tag:'2026-12-07',von:'08:00',bis:'09:00'}
test('validiert Standorttermin',()=>assert.equal(pruefeEintrag(a),true))
test('ungültiges Datum und Zeit',()=>{assert.equal(pruefeEintrag({...a,tag:'2026-02-30'}),false);assert.equal(pruefeEintrag({...a,bis:'08:00'}),false)})
test('betriebsübergreifender Konflikt',()=>assert.deepEqual(konflikte([a,{...a,betrieb:'Partnerbetrieb',ressource:' bühne 1 '}]),[[0,1]]))
test('angrenzende Termine konfliktfrei',()=>assert.deepEqual(konflikte([a,{...a,von:'09:00',bis:'10:00'}]),[]))
test('andere Ressourcen konfliktfrei',()=>assert.deepEqual(konflikte([a,{...a,ressource:'Bühne 2'}]),[]))
test('centgenaue Aufteilung',()=>assert.deepEqual(kostenanteil('10.01','50'),{eigen:5.01,partner:5}))
test('ungültige Kosten',()=>{assert.equal(kostenanteil(10,101),null);assert.equal(kostenanteil('',50),null)})
test('Export nur explizite Felder',()=>{const x=JSON.parse(freigabeEntwurf([{...a,kunde:'privat'}]));assert.equal(x.termine[0].kunde,undefined);assert.throws(()=>freigabeEntwurf([{}]))})
