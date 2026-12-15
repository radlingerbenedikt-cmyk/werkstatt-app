import test from 'node:test'
import assert from 'node:assert/strict'
import {masterCockpit,briefing} from '../src/lib/mastercockpit.js'
const u={kosten:100,bedarf:200,rate:50,zielrate:100,fehlend:0,monat:10},r={roh:100,saldo:0,abweichung:-100}
test('index uses three capped ratios',()=>assert.equal(masterCockpit(u,r).score,67))
test('missing month suppresses score',()=>assert.equal(masterCockpit(u).score,null))
test('missing purchase costs suppress weekly ratio',()=>assert.equal(masterCockpit({...u,fehlend:1},r).checks[2].ratio,null))
test('zero target unavailable',()=>assert.equal(masterCockpit({...u,kosten:0},r).score,null))
test('negative actual clipped only in score',()=>{const x=masterCockpit(u,{...r,roh:-100});assert.equal(x.score,17);assert.equal(x.checks[0].ratio,-1)})
test('overachievement capped',()=>assert.equal(masterCockpit({...u,rate:200},{...r,roh:500}).score,100))
test('priority sorted',()=>{const a=masterCockpit({...u,fehlend:2},r).actions;assert.equal(a[0].prioritaet,1);assert.ok(a.every((x,i)=>!i||x.prioritaet>=a[i-1].prioritaet))})
test('briefing includes periods and missing data',()=>assert.match(briefing(masterCockpit(u),'2026-11','2026-12-04'),/2026-11[\s\S]*nicht verfügbar/))
