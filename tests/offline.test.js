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

test('Offline-Wartestatus zeigt Alter und Blockierung', async()=>{const {queueStatus}=await import('../src/lib/offline.js');assert.deepEqual(queueStatus([{id:7,typ:'foto',beschreibung:'Foto RO-A 1',fehler:'abgelehnt',erstellt:60000,versuche:5}],180000),{anzahl:1,blockiert:true,aeltesteMinuten:2,ersterTyp:'foto',haengt:{id:7,was:'Foto RO-A 1',grund:'abgelehnt'}});assert.equal(queueStatus([{id:7,typ:'foto',erstellt:1,versuche:4}],2).haengt,null)})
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

test('Gemerkte Kundendaten laufen nach einer Woche ab, auch ohne Anmeldung', async () => {
  const { cacheAblaufen, CACHE_TAGE } = await import('../src/lib/offline.js')
  const jetzt = 1e12, tag = 86400000, m = new Map([
    ['wc:v2:neu', JSON.stringify({ t: jetzt - tag, daten: 1 })], ['wc:v2:alt', JSON.stringify({ t: jetzt - (CACHE_TAGE + 1) * tag, daten: 1 })],
    ['wc:v2:zukunft', JSON.stringify({ t: jetzt + 9 * tag })], ['wc:v2:kaputt', '{'], ['wc:uralt', '{"daten":1}'], ['werkstatt-theme', 'dunkel']])
  const sp = { get length() { return m.size }, key: (i) => [...m.keys()][i], getItem: (k) => m.get(k), removeItem: (k) => m.delete(k) }
  assert.equal(cacheAblaufen(sp, jetzt), 4)
  assert.deepEqual([...m.keys()], ['wc:v2:neu', 'werkstatt-theme'])
  assert.equal(cacheAblaufen(null), 0)
})

/** Kleinste IndexedDB für die Warteschlange */
function falscheDb(rows) {
  const m = new Map(rows.map((r) => [r.id, r]))
  const spaeter = (o, f) => queueMicrotask(() => { f?.(o); o.onsuccess?.() })
  return { m, open() {
    const r = { result: { close() {}, transaction() {
      const t = { objectStore: () => ({ getAll: () => ({ result: [...m.values()] }), delete: (id) => { m.delete(id) }, put: (j) => { m.set(j.id, j) } }) }
      setTimeout(() => t.oncomplete?.(), 0)
      return t
    } } }
    spaeter(r); return r
  } }
}
test('Verwerfen: nur der vorderste, endgültig abgelehnte Vorgang des eigenen Kontos', async () => {
  const o = await import('../src/lib/offline.js')
  const ich = o.offlineScope('p', 'ich'), andere = o.offlineScope('p', 'andere')
  const db = falscheDb([{ id: 1, owner: andere, versuche: 5 }, { id: 2, owner: ich, typ: 'nichts', versuche: 5 }, { id: 3, owner: ich, typ: 'nichts', versuche: 0 }])
  globalThis.indexedDB = db
  try {
    o.setOfflineScope(ich)
    assert.equal(await o.verwerfen(1), false, 'fremdes Konto')
    assert.equal(await o.verwerfen(3), false, 'nicht der vorderste')
    assert.equal(await o.verwerfen(2), true)
    assert.deepEqual([...db.m.keys()], [1, 3])
    await new Promise((r) => setTimeout(r, 80))   // die Übertragung der übrigen läuft von selbst an und endet
    assert.equal(db.m.get(3).versuche, 1, 'nächster Vorgang wurde versucht')
    assert.equal(await o.verwerfen(3), false, 'noch nicht fünfmal abgelehnt')
    await new Promise((r) => setTimeout(r, 60))
  } finally { o.setOfflineScope(null); await new Promise((r) => setTimeout(r, 20)); delete globalThis.indexedDB }
})
