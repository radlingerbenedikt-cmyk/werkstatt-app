import test from 'node:test'
import assert from 'node:assert/strict'
import { fehlteile } from '../src/lib/fehlteile.js'
const a=[{id:'a',status:'angenommen'},{id:'b',status:'in_arbeit'},{id:'c',status:'fertig'}]
const artikel=[{id:'x',bezeichnung:'Öl',aktiv:true,bestandsgefuehrt:true},{id:'y',bezeichnung:'Arbeit',aktiv:true,bestandsgefuehrt:false}]
test('gemeinsamer Bedarf und Dezimalmengen',()=>{
 const r=fehlteile(a,[{auftrag_id:'a',artikel_id:'x',menge:2.1},{auftrag_id:'b',artikel_id:'x',menge:3.2},{auftrag_id:'c',artikel_id:'x',menge:99},{auftrag_id:'a',artikel_id:'y',menge:9}],artikel,[{id:'x',bestand:4.2}]);assert.equal(r.length,1);assert.equal(r[0].fehlt,1.1);assert.equal(r[0].auftraege.length,2)
})
test('fehlender Bestand ist unbekannt, ausreichender Bestand kein Hinweis',()=>{
 const p=[{auftrag_id:'a',artikel_id:'x',menge:2}];assert.equal(fehlteile(a,p,artikel,[])[0].fehlt,null);assert.equal(fehlteile(a,p,artikel,[{id:'x',bestand:2}]).length,0)
})
