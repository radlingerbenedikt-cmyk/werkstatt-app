import {test} from 'node:test'
import assert from 'node:assert/strict'
import {portalHistorie} from '../src/lib/portalhistorie.js'
const r={id:'a',fahrzeug_id:'f',datum:'2026-01-01'}
test('Historie neueste zuerst',()=>assert.deepEqual(portalHistorie([r,{...r,id:'b',datum:'2026-02-01'}]).map(x=>x.id),['b','a']))
test('fehlende Fahrzeugzuordnung und Kilometer',()=>{assert.equal(portalHistorie([{},r]).length,1);assert.equal(portalHistorie([r])[0].km,null);assert.equal(portalHistorie([{...r,km_stand:0}])[0].km,0)})
test('nur erlaubte Anzeigefelder',()=>{const x=portalHistorie([{...r,arbeiten:['Ölwechsel',null,{}],ek_netto:42}])[0];assert.deepEqual(x.arbeiten,['Ölwechsel']);assert.equal(x.ek_netto,undefined);assert.deepEqual(portalHistorie(null),[])})
