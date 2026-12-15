import { test } from 'node:test'
import assert from 'node:assert/strict'
import { abrufen } from '../supabase/functions/postfach-abrufen/abruf.js'
function fixture(mails, speichern = async () => true) {
  const seen = []; let closed = false
  class ImapFlow {
    async connect() {}
    async getMailboxLock() { return { release() {} } }
    async search() { return mails.map((_,i)=>i+1) }
    async fetchOne(uid) { return {source:mails[Number(uid)-1]} }
    async messageFlagsAdd(uid) { seen.push(uid) }
    async logout() { closed=true }
  }
  return {seen, closed:()=>closed, run:()=>abrufen({ImapFlow, simpleParser:async x=>x, cfg:{}, speichern})}
}
const mail = (content, filename='a.pdf') => ({attachments:[{filename,content,contentType:'application/octet-stream'}]})
test('Postfach: leere Anhänge bleiben ungelesen, nächste Mail verarbeitet', async()=>{
  const f=fixture([mail(new Uint8Array()),mail(new Uint8Array([1]))]); const r=await f.run(); assert.equal(r.abgelehnt,1); assert.equal(r.anhaenge,1); assert.deepEqual(f.seen,['2']); assert.ok(f.closed())
})
test('Postfach: Speicherfehler blockiert nicht nachfolgende Mail',async()=>{
  let n=0; const f=fixture([mail(new Uint8Array([1])),mail(new Uint8Array([2]))],async()=>{if(!n++)throw Error('db');return true}); const r=await f.run(); assert.equal(r.fehler,1); assert.deepEqual(f.seen,['2'])
})
test('Postfach: Dubletten werden gezählt, übergroße Anhänge abgelehnt',async()=>{
  const f=fixture([mail(new Uint8Array([1])),mail(new Uint8Array(15*1024*1024+1))],async()=>false); const r=await f.run(); assert.equal(r.doppelt,1); assert.equal(r.abgelehnt,1); assert.deepEqual(f.seen,['1'])
})
