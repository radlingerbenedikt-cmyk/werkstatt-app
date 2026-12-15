import test from 'node:test'
import assert from 'node:assert/strict'
import {restorePlan,searchPlans} from '../src/lib/planrestore.js'
const e={e:{power:'3',hours:4,days:220,price:.3,percent:20},m:{start:10,end:20,days:2},d:{hours:4,rate:120}}
test('restore energy normalizes numeric strings',()=>assert.equal(restorePlan('energie',e).e.power,3))
test('reject missing groups',()=>assert.throws(()=>restorePlan('energie',{})))
test('reject invalid meter',()=>assert.throws(()=>restorePlan('energie',{...e,m:{...e.m,end:0}})))
test('reject boolean',()=>assert.throws(()=>restorePlan('energie',{...e,e:{...e.e,power:true}})))
test('equipment restores only allowed fields',()=>assert.deepEqual(restorePlan('betriebsmittel',{rows:[{id:1,name:'Lift',due:'',extra:1}]}),{rows:[{id:1,name:'Lift',due:''}]}))
test('reject duplicate ids',()=>assert.throws(()=>restorePlan('betriebsmittel',{rows:[{id:1,name:'A',due:''},{id:1,name:'B',due:''}]})))
test('reject impossible date',()=>assert.throws(()=>restorePlan('betriebsmittel',{rows:[{id:1,name:'A',due:'2026-02-30'}]})))
test('search by title and type',()=>assert.equal(searchPlans([{titel:'Öl',art:'energie'},{titel:'Öl',art:'fuhrpark'}],'ÖL','energie').length,1))
test('fleet restore',()=>assert.equal(restorePlan('fuhrpark',{x:{count:5,years:4,km:20000,price:30000,residual:12000,annual:4000,lease:400,upfront:2000,end:500},u:{available:220,used:800},v:{fee:80,visits:2,material:120,hours:2,rate:35},m:{current:80000,next:90000,annual:20000}}).x.count,5))
