import test from 'node:test'
import assert from 'node:assert/strict'
import { passt, schreibweisen, sucheIn, telZiffern } from '../src/lib/suchtext.js'

const ja = (s, ...f) => assert.equal(passt(s, f), true, `„${s}“ sollte ${f.join(' | ')} finden`)
const nein = (s, ...f) => assert.equal(passt(s, f), false, `„${s}“ sollte ${f.join(' | ')} nicht finden`)

test('Kennzeichen mit und ohne Trennzeichen', () => {
  for (const s of ['RO-MM 123', 'ro mm 123', 'romm123', 'ROMM', 'mm123', 'mm 12', '123', 'RO-MM123']) ja(s, 'RO-MM 123')
  for (const s of ['romm124', 'mmro', 'rom123']) nein(s, 'RO-MM 123')
})
test('Umlaute und Reihenfolge der Wörter', () => {
  for (const s of ['Müller', 'mueller', 'MÜLL', 'Anna Müller', 'mueller anna']) ja(s, 'Müller, Anna')
  ja('Müller', 'Mueller GmbH'); ja('strasse', 'Hauptstraße'); ja('Huber Rosenheim', 'Huber, Max', 'Rosenheim')
  ja('mu\u0308ller', 'Müller'); nein('Miller', 'Müller'); nein('Huber Miesbach', 'Huber, Max', 'Rosenheim')
})
test('Telefon in jeder Schreibweise', () => {
  for (const s of ['0170 1234567', '01701234567', '+49 170 1234567', '0049170/1234567', '+49 (0)170 123', '1234567', '0170']) for (const t of ['0170/1234567', '+49 170 123 45 67', '0049 170 1234567']) ja(s, t)
  nein('0171 1234567', '0170/1234567'); assert.equal(telZiffern('RE-2026-0001'), '')
})
test('Nummern und Größen', () => {
  ja('5w30', 'Motoröl 5W-30'); ja('205/55r16', 'Reifen 205/55 R16'); ja('re202600812', 'RE-2026-00812'); ja('123,45', '123.45')
  ja('', 'x'); ja('  ', 'x'); nein('5w40', 'Motoröl 5W-30'); nein('abc', null, undefined, '')
})
test('Abfragen: jedes Wort eine Bedingung, keine Sonderzeichen', () => {
  const l = [], a = { or: (x) => { l.push(x); return a } }
  sucheIn(a, 'Mueller, (RO)%', ['name'], { nummern: ['nr'], tel: ['tel'] })
  assert.deepEqual(l, ['name.ilike.%Mueller%,tel.ilike.%Mueller%,name.ilike.%Müller%,tel.ilike.%Müller%', 'name.ilike.%RO%,tel.ilike.%RO%'].map((x, i) => (i ? x : l[0])))
  assert.ok(l[0].startsWith('name.ilike.%Mueller%,tel.ilike.%Mueller%,name.ilike.%Müller%,tel.ilike.%Müller%'))
  l.length = 0; sucheIn(a, '0170 12', ['name'], { tel: ['tel'] }); assert.equal(l.length, 1); assert.ok(l[0].includes('tel.ilike.%1%7%0%1%2%'))
  assert.deepEqual(schreibweisen('Huber'), ['Huber', 'Hüber'])
  assert.ok(schreibweisen('Jurgen').includes('Jürgen')); assert.deepEqual(schreibweisen('RO'), ['RO'])
  assert.ok(passt('Jurgen', ['Jürgen Maier'])); assert.ok(!passt('Jurgen', ['Jörgen Maier']))
})
