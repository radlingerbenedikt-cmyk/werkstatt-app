import test from 'node:test'
import assert from 'node:assert/strict'
import {energy,meter,airSavings,maintenance,downtime} from '../src/lib/workshopiot.js'
test('energy',()=>assert.deepEqual(energy(3,4,220,.3),{kwh:2640,cost:792}))
test('invalid hours',()=>assert.equal(energy(3,25,220,.3),null))
test('meter',()=>assert.deepEqual(meter(100,400,30,.3),{kwh:300,daily:10,cost:90}))
test('meter reversal',()=>assert.equal(meter(400,100,30,.3),null))
test('air savings',()=>assert.equal(airSavings(3,4,220,.3,20).savedKwh,528))
test('invalid savings',()=>assert.equal(airSavings(3,4,220,.3,101),null))
test('maintenance status',()=>assert.deepEqual(maintenance([{due:''},{due:'2026-12-04'},{due:'2026-12-20'},{due:'2027-03-01'}],'2026-12-04').map(x=>x.status),['fällig','bald','geplant','offen']))
test('invalid date',()=>assert.equal(maintenance([{due:'2026-02-30'}],'2026-12-04')[0].days,null))
test('downtime',()=>assert.equal(downtime(4,120),480))
