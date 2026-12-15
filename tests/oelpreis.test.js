import test from 'node:test'
import assert from 'node:assert/strict'
import {oelpreis} from '../src/lib/oelpreis.js'
const b={grundpreis:99,inklLiter:4,liter:5,aufpreis:15,qualitaet:0,ekLiter:6,filter:9,sonst:3,minimum:60,ust:19}
test('Mehrliter und Material',()=>{const k=oelpreis(b);assert.equal(k.brutto,114);assert.equal(k.material,42);assert.equal(k.db,53.8);assert.equal(k.mindestpreis,121.38);assert.equal(k.unterZiel,true)})
test('Weniger Öl ohne Rabatt',()=>assert.equal(oelpreis({...b,liter:3}).brutto,99))
test('Qualitätsaufschlag und Kleinunternehmer',()=>assert.equal(oelpreis({...b,qualitaet:10,ust:0}).db,82))
test('Ungültige Eingaben',()=>{for(const e of [{liter:0},{filter:''},{ekLiter:-1},{ust:101}])assert.equal(oelpreis({...b,...e}),null)})
test('Mindestpreis deckt Ziel',()=>{const k=oelpreis({...b,minimum:60.01});assert.ok(oelpreis({...b,grundpreis:k.mindestpreis,inklLiter:5,minimum:60.01}).db>=60.01)})
