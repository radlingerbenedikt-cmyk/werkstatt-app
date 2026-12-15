import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mileage,wear,planDate,battery,lifecycle} from '../src/lib/maintenancepro.js'
const m={firstDate:'2026-01-01',lastDate:'2026-01-11',firstKm:1000,lastKm:2000}
test('mileage daily and age',()=>{const r=mileage(m,'2026-01-21');assert.equal(r.daily,100);assert.equal(r.ageDays,10);assert.equal(r.annual,36500)})
test('reject future and invalid date',()=>{assert.throws(()=>mileage(m,'2026-01-10'));assert.throws(()=>mileage({...m,firstDate:'2026-02-30'},'2026-03-01'))})
test('reject reversed mileage and missing input',()=>{assert.throws(()=>mileage({...m,lastKm:1},'2026-01-21'));assert.throws(()=>mileage({...m,lastKm:''},'2026-01-21'))})
test('target date from measurement not today',()=>assert.equal(planDate(mileage(m,'2026-01-21'),4000),'2026-01-31'))
test('wear linear',()=>assert.equal(wear({first:8,last:6,firstKm:1000,lastKm:11000,limit:4}).remainingKm,10000))
test('wear threshold and flat trend',()=>{const f={first:6,last:6,firstKm:1000,lastKm:2000,limit:4};assert.equal(wear(f).remainingKm,null);assert.equal(wear({...f,limit:6}).remainingKm,0);assert.throws(()=>wear({...f,last:7}))})
test('battery ratio and invalid denominator',()=>{assert.equal(battery({measured:400,rated:500}),80);assert.throws(()=>battery({measured:400,rated:0}))})
test('lifecycle and zero mileage',()=>{const f={purchase:20000,resale:10000,years:5,annualKm:10000,annualOther:1000,annualService:500};assert.equal(lifecycle(f).total,17500);assert.equal(lifecycle(f).perKm,.35);assert.equal(lifecycle({...f,annualKm:0}).perKm,null)})
