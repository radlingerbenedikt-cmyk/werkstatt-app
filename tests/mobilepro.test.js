import test from 'node:test'
import assert from 'node:assert/strict'
import { fahrzeugCode, leseFahrzeugCode, kalenderDatei } from '../src/lib/mobilepro.js'
const id='12345678-1234-1234-1234-123456789abc'
test('QR roundtrip',()=>assert.equal(leseFahrzeugCode(fahrzeugCode(id)),id))
test('QR rejects URLs',()=>assert.equal(leseFahrzeugCode('https://example.com/'+id),null))
test('QR rejects malformed UUID',()=>assert.throws(()=>fahrzeugCode('abc')))
test('QR rejects appended payload',()=>assert.equal(leseFahrzeugCode(fahrzeugCode(id)+'?x=1'),null))
test('ICS UTC across DST',()=>{const x=kalenderDatei({id,termin:'2026-10-25T02:30:00+02:00',dauer_min:60},new Date('2026-01-01Z'));assert.match(x,/DTSTART:20261025T003000Z\r\nDTEND:20261025T013000Z/);assert.match(x,/DTSTAMP:20260101T000000Z/)})
test('ICS rejects invalid duration',()=>assert.throws(()=>kalenderDatei({id,termin:'2026-01-01Z',dauer_min:0})))
test('ICS rejects invalid date',()=>assert.throws(()=>kalenderDatei({id,termin:'bad',dauer_min:30})))
test('ICS no customer data',()=>assert.doesNotMatch(kalenderDatei({id,termin:'2026-01-01Z',dauer_min:30,kunde:'SECRET'}),/SECRET/))
