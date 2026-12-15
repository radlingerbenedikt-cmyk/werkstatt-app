import test from 'node:test'
import assert from 'node:assert/strict'
import {empfehlungen} from '../src/lib/unternehmensberater.js'
test('priorisiert Kostendeckung und berechnet Zeitpotenzial',()=>{const a=empfehlungen({roh:100,saldo:-50,abweichung:-100,v:5,i:10,u:100,umsatzDelta:-20},{satz:120,stunden:100});assert.equal(a[0].id,'kosten');assert.equal(a.find(x=>x.id==='zeit').potenzial,600);assert.ok(a.some(x=>x.id==='preis'));assert.ok(a.some(x=>x.id==='umsatz'))})
test('fehlender Rohertrag unterdrückt Ertragsempfehlungen',()=>{assert.deepEqual(empfehlungen({roh:null,saldo:-50,abweichung:-100}).map(x=>x.id),['daten']);assert.deepEqual(empfehlungen(null),[])})
test('keine Warnung bei gesunden oder fehlenden Kennzahlen',()=>{assert.deepEqual(empfehlungen({roh:100,saldo:0,abweichung:0,v:9,i:10,u:100,umsatzDelta:0}),[]);assert.deepEqual(empfehlungen({roh:100,v:null,i:10}),[])})
