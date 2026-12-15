import {test} from 'node:test'
import assert from 'node:assert/strict'
import {workflowPlan,workflowFilter} from '../src/lib/workflow.js'
const base={stand:'2026-12-04T10:00:00Z',auftraege:[],material:[],aufgaben:[],posten:[],fahrzeuge:[],wartung:[]}
const plan=x=>workflowPlan({...base,...x})
test('Vorbereitung erkennt fehlende Angaben',()=>assert.equal(plan({auftraege:[{id:'a',status:'angenommen'}]}).items[0].art,'vorbereitung'))
test('Terminfenster 48 Stunden, keine vergangenen Termine',()=>{const a={id:'a',status:'angenommen',kundenwunsch:'Öl',dauer_min:30};assert.equal(plan({auftraege:[{...a,termin:'2026-12-06T10:00:00Z'}]}).items[0].art,'termin');assert.equal(plan({auftraege:[{...a,termin:'2026-12-03T10:00:00Z'}]}).items.length,0)})
test('Abholung ohne doppelte Nachlaufnachricht',()=>assert.equal(plan({auftraege:[{id:'a',status:'fertig'}],aufgaben:[{art:'nachricht'}]}).items.length,1))
test('Zahlung nur positiv und überfällig',()=>assert.equal(plan({posten:[{id:'a',offen:1,zahlungsziel:'2026-12-03'},{id:'b',offen:0,zahlungsziel:'2026-12-03'},{id:'c',offen:1,zahlungsziel:'2026-12-04'}]}).items.length,1))
test('Wartung nur neueste Revision und aktive geladene Fahrzeuge',()=>{const a={id:'a',kunde_id:'k',naechste_hu:'2026-12-30'};const r={fahrzeug_id:'a',arbeit:'Öl'};assert.equal(plan({fahrzeuge:[a],wartung:[{...r,id:'new',faellig_am:'2027-12-01'},{...r,id:'old',faellig_am:'2026-01-01'}]}).items.length,1)})
test('Unbekannte Quellen bleiben sichtbar',()=>assert.ok(plan({posten:null}).unknown.includes('Offene Posten')))
test('Filter und Material unbekannt',()=>{const p=plan({material:[{artikel:{id:'a',bezeichnung:'Filter'},fehlt:null}]});assert.equal(workflowFilter(p.items,['material']).length,1);assert.equal(workflowFilter(p.items,[]).length,0)})
