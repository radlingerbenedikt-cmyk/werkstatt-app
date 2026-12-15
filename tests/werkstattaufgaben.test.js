import {test} from 'node:test'
import assert from 'node:assert/strict'
import {werkstattaufgaben as w} from '../src/lib/werkstattaufgaben.js'
const now='2026-12-03T12:00:00Z'
test('offene Freigabe, Termin und fehlende Zeit priorisiert',()=>{
 const a=w([{id:'a',status:'in_arbeit',ueber:true,ist:0}], [{auftrag_id:'a',status:'offen',gueltig_bis:'2026-12-01'}],[],now)
 assert.deepEqual(a.map(x=>x.art),['freigabe','termin','zeit']); assert.match(a[0].text,/abgelaufen/)
})
test('festgeschriebene Stornierung und Abholung',()=>{
 const a={id:'a',status:'fertig',ist:60,abholung:'2026-12-01',benachrichtigt_am:now}
 const r={id:'r',auftrag_id:'a',typ:'rechnung',status:'festgeschrieben'}
 assert.deepEqual(w([a],[],[r],now).map(x=>x.art),['abholung'])
 assert.deepEqual(w([a],[],[r,{typ:'storno',status:'festgeschrieben',storno_von_id:'r'}],now).map(x=>x.art),['abholung','rechnung'])
})
test('laufende Uhr und erledigte Freigabe erzeugen keinen Hinweis',()=>assert.deepEqual(w([{id:'a',status:'in_arbeit',ist:0,laeuft:true}],[{auftrag_id:'a',status:'freigegeben'}],[],now),[]))
