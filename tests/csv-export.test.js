import test from 'node:test'
import assert from 'node:assert/strict'
import { csvExport, csvZeilen } from '../src/lib/csv.js'

test('Formeln in Texten werden entschärft', () => {
  const csv = csvExport([{ kunde: '=HYPERLINK("http://x","Klick")', a: '+49 171', b: '@SUM(A1)', c: '-1+2', d: 'Max Müller' }])
  const [, zeile] = csvZeilen(csv.slice(1))
  assert.deepEqual(zeile, ["'=HYPERLINK(\"http://x\",\"Klick\")", "'+49 171", "'@SUM(A1)", "'-1+2", 'Max Müller'])
})

test('Zahlen bleiben Zahlen, auch negative', () => {
  const csv = csvExport([{ betrag: -12.5, netto: 100 }])
  assert.equal(csv, '﻿betrag;netto\r\n-12,5;100')
})

test('Semikolon, Anführungszeichen und Zeilenumbruch werden korrekt gequotet', () => {
  const csv = csvExport([{ t: 'a;b', u: 'sagt "hallo"', v: 'zwei\nZeilen', w: null }])
  assert.deepEqual(csvZeilen(csv.slice(1))[1], ['a;b', 'sagt "hallo"', 'zwei\nZeilen', ''])
})

test('Leere Liste ergibt leere Datei', () => assert.equal(csvExport([]), ''))
