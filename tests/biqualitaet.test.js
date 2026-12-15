import test from 'node:test'
import assert from 'node:assert/strict'
import {biQualitaet} from '../src/lib/biqualitaet.js'
import {biZeitraum} from '../src/lib/businessintelligence.js'
const r={monat:1,umsatz:100,rohertrag:80,ohne_ek:0,verkaufte_minuten:60,ist_minuten:60}
const d={umsatz:100,arbeit:70,teile:30,sonstige:0,material:20,fehlend:0}
test('BI Abgleich konsistent',()=>assert.ok(biQualitaet([r],d,1).every(c=>c.ok)))
test('BI Abweichungen und fehlende Werte',()=>{assert.equal(biQualitaet([r,r],d,1)[0].ok,false);assert.equal(biQualitaet([r],{...d,material:30},1)[4].ok,false);assert.equal(biQualitaet([r],null,1)[2].ok,false)})
test('BI ungültige Kostenanzahl und Leerwerte',()=>{assert.equal(biZeitraum([{...r,ohne_ek:-1},{...r,monat:2,ohne_ek:1}],2,100).roh,null);assert.equal(biZeitraum([{...r,umsatz:' '}],1,100).umsatz,null)})
