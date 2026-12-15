import test from 'node:test'
import assert from 'node:assert/strict'
import {staffPlan,shiftBalance,trainingPlan} from '../src/lib/hrpro.js'
const x={salary:3500,employer:20,extras:1200,weekly:40,weeks:52,absence:8,util:75,rate:120,demand:2000}
test('annual employer cost',()=>assert.equal(staffPlan(x).cost,51600))
test('productive hours',()=>assert.equal(staffPlan(x).productive,1320))
test('staff demand rounds up',()=>assert.equal(staffPlan(x).required,2))
test('zero productivity',()=>assert.equal(staffPlan({...x,util:0}).costHour,null))
test('invalid absence',()=>assert.equal(staffPlan({...x,absence:53}),null))
test('blank input rejected',()=>assert.equal(staffPlan({...x,salary:''}),null))
test('shift balance',()=>assert.deepEqual(shiftBalance([{planned:8,actual:9},{planned:8,actual:6}]),{planned:16,actual:15,balance:-1}))
test('invalid shift',()=>assert.equal(shiftBalance([{planned:25,actual:0}]),null))
test('training cost',()=>assert.equal(trainingPlan([{fee:500,hours:8,rate:120}]),1460))
