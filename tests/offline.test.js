import test from 'node:test'
import assert from 'node:assert/strict'
import { synchronisiereJobs } from '../src/lib/offline.js'
const setup = (versuche=4) => {
 const events=[]; const liste=[{id:1,versuche},{id:2,versuche:0}]
 return {events, args:{liste, offline:()=>false, senden:async j=>{events.push(['send',j.id]);throw Error('Serverfehler')}, entfernen:async id=>events.push(['delete',id]), aktualisieren:async j=>events.push(['save',j.id,j.versuche])}}
}
test('fünfter Fehler bleibt gespeichert, FIFO stoppt',async()=>{const {events,args}=setup();await synchronisiereJobs(args);assert.deepEqual(events,[['send',1],['save',1,5]])})
test('blockierter Job nur manuell erneut senden',async()=>{const {events,args}=setup(5);await synchronisiereJobs(args);assert.deepEqual(events,[]);await synchronisiereJobs({...args,manuell:true});assert.deepEqual(events,[['send',1],['save',1,6]])})
test('erfolgreiche Jobs erst nach Versand entfernen',async()=>{const {events,args}=setup(0);await synchronisiereJobs({...args,senden:async j=>events.push(['send',j.id])});assert.deepEqual(events,[['send',1],['delete',1],['send',2],['delete',2]])})
test('Netzfehler verbraucht keinen Versuch',async()=>{const {events,args}=setup();await synchronisiereJobs({...args,senden:async()=>{throw Error('Failed to fetch')}});assert.deepEqual(events,[])})

test('Offline-Wartestatus zeigt Alter und Blockierung', async()=>{const {queueStatus}=await import('../src/lib/offline.js');assert.deepEqual(queueStatus([{typ:'foto',erstellt:60000,versuche:5}],180000),{anzahl:1,blockiert:true,aeltesteMinuten:2,ersterTyp:'foto'})})
test('Leere Warteschlange hat kein Alter',async()=>{const {queueStatus}=await import('../src/lib/offline.js');assert.equal(queueStatus([]).aeltesteMinuten,null)})
test('Offline während FIFO stoppt vor nächstem Versand',async()=>{const {events,args}=setup(0);await synchronisiereJobs({...args,offline:()=>events.length>0,senden:async j=>events.push(['send',j.id])});assert.deepEqual(events,[['send',1],['delete',1]])})
test('Unregistrierte Offline-Aktion wird abgelehnt',async()=>{const {einreihen}=await import('../src/lib/offline.js');await assert.rejects(einreihen('constructor',{},''),/nicht registriert/)})

test('Offline-Kontext trennt Projekte und Benutzer',async()=>{const {offlineScope}=await import('../src/lib/offline.js');assert.notEqual(offlineScope('a','u'),offlineScope('b','u'));assert.notEqual(offlineScope('a','u'),offlineScope('a','v'));assert.equal(offlineScope('a',null),null)})
test('Altbestand ohne Eigentümer wird nicht übertragen',async()=>{const {scopedJobs}=await import('../src/lib/offline.js');assert.deepEqual(scopedJobs([{id:1},{id:2,owner:'a'},{id:3,owner:'b'}],'a'),[{id:2,owner:'a'}]);assert.deepEqual(scopedJobs([{id:1}],null),[])})
test('Cache ohne aktive Sitzung bleibt unzugänglich',async()=>{const {cacheLesen,setOfflineScope}=await import('../src/lib/offline.js');setOfflineScope(null);assert.equal(cacheLesen('kunden'),null)})

import { cacheLeeren, offlineScope as scopeFuerLeeren } from '../src/lib/offline.js'
function speicher(init) {
  const m = new Map(Object.entries(init))
  return { get length() { return m.size }, key: (i) => [...m.keys()][i] ?? null, removeItem: (k) => m.delete(k), keys: () => [...m.keys()] }
}
test('Abmelden löscht nur die Anzeige-Caches des eigenen Benutzers', () => {
  const ich = scopeFuerLeeren('https://p.supabase.co', 'u1')
  const anderer = scopeFuerLeeren('https://p.supabase.co', 'u2')
  const k = (o, s) => 'wc:v2:' + JSON.stringify([o, s])
  const sp = speicher({ [k(ich, 'kunden')]: '1', [k(ich, 'halle')]: '2', [k(anderer, 'kunden')]: '3', 'sb-p-auth-token': 'x', andere: 'y' })
  assert.equal(cacheLeeren(ich, sp), 2)
  assert.deepEqual(sp.keys().sort(), [k(anderer, 'kunden'), 'andere', 'sb-p-auth-token'].sort())
  assert.equal(cacheLeeren(null, sp), 0)
})
