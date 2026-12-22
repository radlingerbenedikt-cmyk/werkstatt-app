import { test } from 'node:test'
import assert from 'node:assert/strict'
import { abrufen, empfangen, sauber } from '../supabase/functions/postfach-abrufen/abruf.js'
function fixture(mails, speichern = async () => true) {
  const seen = [], stern = []; let closed = false
  class ImapFlow {
    async connect() {}
    async getMailboxLock() { return { release() {} } }
    async search(q) { assert.deepEqual(q, { seen: false, flagged: false }); return mails.map((_,i)=>i+1) }
    async fetchOne(uid, q) { const m = mails[Number(uid)-1]; if (q.size) return { size: m.size || 100 }; assert.ok(!m.size, 'Riesenmail darf nicht geladen werden'); return {source:m} }
    async messageFlagsAdd(uid, f) { (f[0] === '\\Seen' ? seen : stern).push(uid) }
    async logout() { closed=true }
  }
  return {seen, stern, closed:()=>closed, run:()=>abrufen({ImapFlow, simpleParser:async x=>{ if (x.kaputt) throw Error('Format'); return x }, cfg:{}, speichern})}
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

test('Postfach: Riesige, unlesbare und abgelehnte Mails bekommen einen Stern und halten nichts auf', async () => {
  const gespeichert = []
  const f = fixture([{ size: 60 * 1024 * 1024 }, { kaputt: true }, mail(new Uint8Array([1]), 'verboten.pdf'), mail(new Uint8Array([2]), 'gut.pdf')], async (a) => {
    if (a.dateiname === 'verboten.pdf') throw Object.assign(Error('check'), { dauerhaft: true })
    gespeichert.push(a.dateiname); return true
  })
  const r = await f.run()
  assert.deepEqual(f.stern, ['1', '2', '3']); assert.deepEqual(f.seen, ['4']); assert.deepEqual(gespeichert, ['gut.pdf']); assert.equal(r.markiert, 3)
})
test('Postfach: Eine Störung der Datenbank markiert nichts, es wird später erneut versucht', async () => {
  const f = fixture([mail(new Uint8Array([1]))], async () => { throw Error('Verbindung') }); await f.run()
  assert.deepEqual(f.stern, []); assert.deepEqual(f.seen, [])
})
test('Postfach: Höchstens 20 Anhänge je Mail', async () => {
  let n = 0
  const f = fixture([{ attachments: Array.from({ length: 500 }, () => ({ filename: 'a.pdf', content: new Uint8Array([1]) })) }], async () => { n++; return true })
  const r = await f.run(); assert.equal(n, 20); assert.equal(r.abgelehnt, 480); assert.deepEqual(f.stern, ['1'])
})
test('Postfach: Angaben des Absenders werden bereinigt', async () => {
  let a
  const f = fixture([{ ...mail(new Uint8Array([1]), '../..\\rech\u202efdp.pdf'), subject: 'Rechnung\r\nBcc: x\u0000' + 'y'.repeat(9999), from: { text: 'A\u0007B' }, date: new Date('2190-01-01') }], async (x) => { a = x; return true })
  await f.run()
  assert.equal(a.dateiname, '.._.._rech fdp.pdf'); assert.ok(a.betreff.startsWith('Rechnung Bcc: x y')); assert.equal(a.betreff.length, 500); assert.equal(a.absender, 'A B')
  assert.ok(new Date(a.empfangen_am) <= new Date()); assert.equal(empfangen('2024-05-01T10:00:00Z'), '2024-05-01T10:00:00.000Z')
  assert.ok(Date.now() - new Date(empfangen('quatsch')) < 5000); assert.ok(Date.now() - new Date(empfangen('1970-01-01')) < 5000); assert.equal(sauber(null, 5), '')
})
