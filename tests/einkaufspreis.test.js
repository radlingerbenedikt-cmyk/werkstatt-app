import {test} from 'node:test'
import assert from 'node:assert/strict'
import {preisAuswirkung} from '../src/lib/einkaufspreis.js'
test('fester VK verliert Rohertrag',()=>{const a=preisAuswirkung(50,60,90,null);assert.equal(a.prozent,20);assert.equal(a.margenverlust,10);assert.equal(a.vorschlag,100)})
test('dynamischer Aufschlag und expliziter VK',()=>{assert.equal(preisAuswirkung(50,60,null,null,40).margenverlust,-4);assert.equal(preisAuswirkung(50,60,90,100).margenverlust,0)})
test('fehlende Basis und ungültige Preise',()=>{assert.equal(preisAuswirkung(0,10,20,null).prozent,null);assert.equal(preisAuswirkung(null,10,20,null),null);assert.equal(preisAuswirkung(10,-1,20,null),null)})
