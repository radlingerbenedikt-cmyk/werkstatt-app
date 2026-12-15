import test from 'node:test'
import assert from 'node:assert/strict'
import {segments,servicePlan,campaign,subscription} from '../src/lib/crmpro.js'
const row=(id,date,customer='a')=>({rechnung_id:id,kunde_id:customer,rechnungsdatum:date,erloes_netto:100,auftrag_id:id})
test('segments: boundary and repeat',()=>{const a=segments([row('1','2025-01-01'),row('2','2026-01-01','b'),row('3','2026-02-01','b')],'2026-03-01',365);assert.deepEqual(a.liste.map(x=>x.segment),['Rückgewinnung','Wiederkehrend'])})
test('segments: invalid threshold',()=>assert.equal(segments([],'2026-01-01',0),null))
const s={minutes:30,rate:60,material:40,price:120,discount:10,count:20,fee:100}
test('service price and break even',()=>{const p=servicePlan(s);assert.equal(p.net,108);assert.equal(p.total,660);assert.equal(p.breakEven,3)})
test('service loss and invalid',()=>{assert.equal(servicePlan({...s,discount:100}).breakEven,null);assert.equal(servicePlan({...s,count:''}),null)})
const c={contacts:100,orders:10,margin:80,cost:200,reward:10}
test('campaign net and ROI',()=>{const p=campaign(c);assert.equal(p.gain,500);assert.equal(p.conversion,10);assert.equal(p.breakEven,3)})
test('campaign invalid and zero denominator',()=>{assert.equal(campaign({...c,orders:101}),null);assert.equal(campaign({...c,orders:0,contacts:0,cost:0}).roi,null)})
test('subscription contribution',()=>assert.deepEqual(subscription({fee:30,months:12,services:2,cost:100,setup:20}),{revenue:360,cost:220,contribution:140,minimumFee:220/12}))
test('subscription invalid',()=>assert.equal(subscription({fee:30,months:0,services:2,cost:100,setup:20}),null))
