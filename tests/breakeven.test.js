import {test} from 'node:test'
import assert from 'node:assert/strict'
import {breakeven} from '../src/lib/breakeven.js'
const d={umsatz:5000,arbeit:3000,teile:2000,sonstige:0,material:1000,fehlend:0}
test('Kostendeckung und Ziel getrennt',()=>{const a=breakeven(d,4500,3500,120,10);assert.equal(a.rest,500);assert.equal(a.zielrest,4000);assert.equal(a.stunden,4.17);assert.equal(a.tag,400)})
test('Überschuss und fehlende Szenariowerte',()=>{const a=breakeven(d,3000,'',0,0);assert.equal(a.rest,0);assert.equal(a.reserve,1000);assert.equal(a.ziel,null);assert.equal(a.stunden,null)})
test('Unvollständige Daten und ungültige Kosten',()=>{assert.equal(breakeven({...d,fehlend:1},4500,0,120,10),null);assert.equal(breakeven(d,-1,0,120,10),null)})
