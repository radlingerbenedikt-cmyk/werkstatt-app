import test from 'node:test'
import assert from 'node:assert/strict'
import { hallenplan } from '../src/lib/hallenplan.js'
const p = [{id:'a',aktiv:true},{id:'b',aktiv:true},{id:'c',aktiv:false}]
test('only running orders count as assigned work',()=>{const r=hallenplan(p,[{status:'fertig',buehne_id:'a'},{status:'in_arbeit',buehne_id:'b'}]);assert.deepEqual(r.plaetze.map(x=>x.status),['ohne_arbeit','belegt']);assert.equal(r.fertig.length,1)})
test('multiple assignments are visible',()=>{assert.equal(hallenplan(p,[{status:'in_arbeit',buehne_id:'a'},{status:'in_arbeit',buehne_id:'a'}]).plaetze[0].status,'konflikt')})
test('inactive and missing assignments remain visible',()=>{const r=hallenplan(p,[{status:'in_arbeit',buehne_id:'c'},{status:'in_arbeit'},{status:'angenommen',unterschrieben_am:'x'}]);assert.equal(r.ohnePlatz.length,2);assert.equal(r.wartend.length,1)})
test('zwei Aufträge am selben Auto sind ein Auto',()=>{const x=hallenplan(p,[{id:'1',fahrzeug_id:'f',status:'in_arbeit',buehne_id:'a'},{id:'2',fahrzeug_id:'f',status:'in_arbeit',buehne_id:'a'}]).plaetze[0];assert.equal(x.status,'belegt')})
