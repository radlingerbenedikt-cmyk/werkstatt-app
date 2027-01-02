import test from 'node:test'
import assert from 'node:assert/strict'
import { GRENZE, dateiLesen } from '../src/lib/dateilesen.js'
import { csvZeilen, dekodiere } from '../src/lib/csv.js'
import { leseTabelle } from '../src/lib/datenuebernahme.js'
import { deBetrag, leseKontoauszug, postenEinzeln } from '../src/lib/bankimport.js'

const datei = (inhalt, name = 'x.csv') => new File([inhalt], name)
const bytes = (...b) => new Uint8Array(b)
const KOPF = 'Buchungstag;Betrag;Name;Verwendungszweck\n'

test('Leere, zu große und unlesbare Dateien: klare Meldung', async () => {
  await assert.rejects(dateiLesen(datei(''), 'tabelle'), /leer/)
  await assert.rejects(dateiLesen({ size: GRENZE.tabelle + 1 }, 'tabelle'), /zu groß \(20,0 MB, erlaubt sind 20 MB\)/)
  await assert.rejects(dateiLesen({ size: 5, arrayBuffer: () => Promise.reject(new Error('NotReadableError')) }, 'konto'), /ließ sich nicht öffnen/)
  await assert.rejects(dateiLesen(datei(bytes(1, 0, 2, 0)), 'tabelle'), /beschädigt/)
})

test('Falsche Sorte wird am Inhalt erkannt, nicht am Namen', async () => {
  const xlsx = bytes(0x50, 0x4b, 3, 4, 0, 0), xls = bytes(0xd0, 0xcf, 0x11, 0xe0), jpg = bytes(0xff, 0xd8, 0xff, 0)
  for (const b of [xlsx, xls]) await assert.rejects(dateiLesen(datei(b), 'tabelle'), /Excel/)
  for (const gut of [xlsx, '%PDF-1.7']) assert.ok((await dateiLesen(datei(gut), 'konto')).length)   // ZIP und PDF prüft der Kontoauszug selbst
  await assert.rejects(dateiLesen(datei(jpg), 'konto'), /CAMT/)
  await assert.rejects(dateiLesen(datei(jpg), 'erechnung'), /Bild/)
  await assert.rejects(dateiLesen(datei('hallo'), 'beleg'), /kein PDF/)
  assert.equal((await dateiLesen(datei('%PDF-1.7'), 'beleg')).length, 8)
  assert.equal((await dateiLesen(datei('a;b'), 'tabelle')).length, 3)
})

test('CSV: Zollzeichen verschluckt nichts, abgeschnittene Datei fällt auf, Unicode-Text aus Excel geht', () => {
  assert.deepEqual(csvZeilen('nr;name\n1;Felge 15" Stahl\n2;Ventil'), [['nr', 'name'], ['1', 'Felge 15" Stahl'], ['2', 'Ventil']])
  assert.throws(() => csvZeilen('nr;name\n1;"Felge\n2;Ventil'), /Zeile 2 fehlt ein schließendes/)
  const u16 = new Uint8Array([0xff, 0xfe, ...new Uint8Array(new Uint16Array([...'nr;ö\n1;ü'].map((c) => c.charCodeAt(0))).buffer)])
  assert.equal(csvZeilen(dekodiere(u16))[1][1], 'ü')
  assert.deepEqual(leseTabelle(new TextEncoder().encode('﻿"Nr";"Name"\n1;A')).kopf, ['Nr', 'Name'])
})

test('Beträge der Bank: Tausenderpunkt und Minus hinten', () => {
  for (const [s, n] of [['1.234', 1234], ['1.234,56', 1234.56], ['-1.234.567', -1234567], ['12,50-', -12.5], ['+7,00 €', 7], ['1,234.56', 1234.56], ['99.90', 99.9], ['', null], ['abc', null]]) assert.equal(deBetrag(s), n, s)
})

test('Kontoauszug: ein unlesbarer Umsatz stoppt alles, Saldozeilen stören nicht', async () => {
  const gut = await leseKontoauszug(datei(KOPF + '01.12.2026;100,00;Max;RE-1\n02.12.2026;-5,00;Bank;Gebühr\n;1.095,00;Kontostand;\n'))
  assert.equal(gut.umsaetze.length, 2)
  await assert.rejects(leseKontoauszug(datei(KOPF + '01.12.2026;100,00;Max;RE-1\n31.02.2026;50,00;Eva;RE-2\n')), /Umsatz 2: .*nichts eingelesen/)
  await assert.rejects(leseKontoauszug(datei(KOPF + '01.12.2026;1OO,00;Max;RE-1\n')), /Umsatz 1/)
  await assert.rejects(leseKontoauszug(datei(KOPF + '2026/12/01;50,00;Max;RE-1\n')), /Umsatz 1/)
  await assert.rejects(leseKontoauszug(datei('foo;bar\n1;2\n')), /CSV nicht erkannt/)
})

test('Sammelbuchung: Einzelposten nur, wenn alle einen Betrag haben und zusammen die Buchung ergeben', () => {
  const e = (betrag, waehrung = 'EUR') => ({ betrag, waehrung })
  assert.equal(postenEinzeln([], 100, 'EUR'), true); assert.equal(postenEinzeln([e(NaN)], 100, 'EUR'), true)          // ein Posten: der Betrag der Buchung gilt
  assert.equal(postenEinzeln([e(40.1), e(59.9)], 100, 'EUR'), true); assert.equal(postenEinzeln([e(120), e(-20)], 100, 'EUR'), true)
  assert.equal(postenEinzeln([e(NaN), e(NaN)], 100, 'EUR'), false); assert.equal(postenEinzeln([e(40), e(50)], 100, 'EUR'), false)
  assert.equal(postenEinzeln([e(40, 'USD'), e(50)], 85, 'EUR'), true)
})
