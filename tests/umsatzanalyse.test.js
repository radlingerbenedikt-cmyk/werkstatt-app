import test from 'node:test'
import assert from 'node:assert/strict'
import {umsatzanalyse} from '../src/lib/umsatzanalyse.js'
const d={umsatz:1000,arbeit:600,teile:350,sonstige:50,material:200,fehlend:0}
test('Überschuss und Marge',()=>assert.deepEqual(umsatzanalyse(d,300,100),{differenz:0,roh:800,ueberschuss:400,marge:40}))
test('fehlende Kosten und inkonsistente Summen',()=>{assert.equal(umsatzanalyse(d,300,'').ueberschuss,null);assert.equal(umsatzanalyse({...d,fehlend:1},0,0).roh,null);assert.equal(umsatzanalyse({...d,teile:349},0,0).roh,null)})
test('Storno und negative Ergebnisse',()=>{assert.equal(umsatzanalyse({umsatz:-100,arbeit:-100,teile:0,sonstige:0,material:0,fehlend:0},20,0).ueberschuss,-120);assert.equal(umsatzanalyse(d,-1,0).ueberschuss,null)})
