import test from 'node:test'
import assert from 'node:assert/strict'
import { fahrzeugFinden, importTreffer } from '../src/lib/fahrzeugtreffer.js'
import { pruefeSchein } from '../src/lib/fahrzeugschein.js'

const FIN = 'WVWZZZ1KZAW000001', FIN2 = 'WVWZZZ1KZAW000002'
const alt = { id: 'alt', kunde_id: 'A', kennzeichen: 'RO-AB 1', fin: FIN, aktiv: true, kunde: { anzeigename: 'Anna Alt' } }
const neu = { id: 'neu', kunde_id: 'B', kennzeichen: 'ro ab1', fin: null, aktiv: true }

test('Kennzeichen bei zwei Kunden: keiner wird geraten', () => {
  const r = fahrzeugFinden([alt, neu], { kennzeichen: 'RO-AB 1' })
  assert.equal(r.eindeutig, null); assert.equal(r.treffer.length, 2)
})
test('FIN entscheidet, stillgelegte Einträge zählen nicht', () => {
  assert.equal(fahrzeugFinden([neu, alt], { fin: FIN.toLowerCase(), kennzeichen: 'RO-AB 1' }).eindeutig, alt)
  assert.equal(fahrzeugFinden([{ ...alt, aktiv: false }, neu], { kennzeichen: 'RO-AB 1' }).eindeutig, neu)
  assert.equal(fahrzeugFinden([{ ...alt, aktiv: false }], { fin: FIN }).eindeutig, null)
})
test('Gleiches Kennzeichen, andere FIN: anderes Auto', () => assert.equal(fahrzeugFinden([alt], { fin: FIN2, kennzeichen: 'RO-AB 1' }).eindeutig, null))
test('Leere Angaben treffen nichts', () => assert.deepEqual(fahrzeugFinden([{ id: 1, kennzeichen: null, fin: null }], { kennzeichen: '', fin: null }).treffer, []))
test('Datenübernahme fasst Fahrzeuge anderer Kunden nicht an', () => {
  assert.deepEqual(importTreffer([alt], { kennzeichen: 'RO-AB 1' }, 'B'), { vorhanden: alt, fremd: true })
  assert.deepEqual(importTreffer([alt], { fin: FIN }, undefined), { vorhanden: alt, fremd: true })
  assert.deepEqual(importTreffer([alt, neu], { kennzeichen: 'RO-AB 1' }, 'B'), { vorhanden: neu, fremd: false })
  assert.deepEqual(importTreffer([{ ...alt, aktiv: false }], { fin: FIN }, 'B'), { vorhanden: null, fremd: false })
})
test('Fahrzeugschein: anderer Halter wird gemeldet', () => {
  const w = (n) => pruefeSchein({ fin: FIN, halter_nachname: n }, [alt]).warnungen
  assert.equal(w('Neumann').length, 1); assert.match(w('Neumann')[0], /anderer Halter/)
  assert.equal(w('ALT').length, 0)
})
