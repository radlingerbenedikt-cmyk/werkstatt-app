import test from 'node:test'
import assert from 'node:assert/strict'
import {werkstattassistent} from '../src/lib/werkstattassistent.js'
test('heutiger Materialbedarf und überfällige Zahlungen zuerst',()=>{
 const r=werkstattassistent({aufgaben:[{id:'a:zeit',prioritaet:3,titel:'A',text:'Zeit',auftrag_id:'a'}],material:[{artikel:{id:'m',bezeichnung:'Filter',einheit:'Stk'},fehlt:2,auftraege:['a']}],auftraege:[{id:'a',heute:true,status:'angenommen'}],posten:[{offen:100,tage_ueberfaellig:2}]})
 assert.deepEqual(r.hinweise.map(x=>x.prioritaet),[1,1,3]);assert.equal(r.unvollstaendig,false)
})
test('fehlende Daten sind nicht gleich leere Daten',()=>{assert.equal(werkstattassistent({aufgaben:[],material:[],auftraege:[],posten:null}).unvollstaendig,true)})
test('Planzeit und unbekannter Bestand, keine Warnung für bezahlte Posten',()=>{
 const r=werkstattassistent({aufgaben:[],material:[{artikel:{id:'m',bezeichnung:'Öl'},fehlt:null,auftraege:['a']}],auftraege:[{id:'a',auftragsnr:'A',zeitUeber:true}],posten:[{offen:0,tage_ueberfaellig:5}]});assert.equal(r.hinweise.length,2);assert.ok(r.hinweise.some(x=>x.text.includes('unbekannt')))
})
