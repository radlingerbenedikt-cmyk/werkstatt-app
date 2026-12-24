import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { feldSpeichern, ganzeZahl, kmLesen, preisFeld, zahlFeld, zahlLesen, zahlOder } from '../src/lib/zahl.js'
import { clean } from '../src/lib/format.js'

test('Eindeutige Zahlen werden richtig gelesen', () => {
  for (const [t, n] of [['1234,56', 1234.56], ['1.234,56', 1234.56], ['1234.56', 1234.56], ['12.500,00 €', 12500], ['1.234.567', 1234567], ['0.125', 0.125], ['1,125', 1.125], [' 12 ', 12], ['-3,5', -3.5],
    ['0', 0], ['45,-', 45], [',5', 0.5], ['12.50', 12.5], [7.125, 7.125], ['', null], [null, null]]) assert.equal(zahlLesen(t), n, String(t))
})
test('Mehrdeutiges und Unsinn wird gemeldet statt geraten', () => {
  assert.throws(() => zahlLesen('1.200'), /nicht eindeutig. Bitte 1200 oder 1,2 eingeben/)
  assert.throws(() => zahlLesen('-12.345'), /nicht eindeutig/)
  for (const t of ['abc', '1,2,3', '1.2.3', '12a', '1.23,4', '--1', NaN, '.', ',']) assert.throws(() => zahlLesen(t), String(t))
  assert.equal(zahlOder('1.200', 0), 0); assert.equal(zahlOder('x'), null)
})
test('Kilometer: Punkt trennt Tausender', () => {
  assert.equal(kmLesen('120.500 km'), 120500); assert.equal(kmLesen(''), null); assert.throws(() => kmLesen('12,5'))
  assert.deepEqual(clean({ km_stand: '120.500', preis: '1.234,50', name: '' }, ['km_stand', 'preis']), { km_stand: 120500, preis: 1234.5, name: null })
  assert.throws(() => clean({ preis: '1.200' }, ['preis']), /nicht eindeutig/)
})
test('Durchklicken ohne Änderung speichert nichts', () => {
  const lauf = (value, defaultValue, alt) => { const target = { value, defaultValue }, rufe = []; feldSpeichern({ target }, alt, (t) => rufe.push(t)); return [rufe, target.value] }
  assert.deepEqual(lauf('1.200', '1.200', 1200), [[], '1.200'])
  assert.deepEqual(lauf('1,50', '1,5', 1.5), [[], '1,5'], 'gleicher Wert: nichts gespeichert, Anzeige wieder einheitlich')
  assert.deepEqual(lauf('6', '5', 5), [['6'], '6']); assert.deepEqual(lauf('3', '', null), [['3'], '3']); assert.deepEqual(lauf('', '5', 5), [[''], ''])
  assert.deepEqual(lauf('1.200', '5', 5), [['1.200'], '5'], 'Unlesbares wird gemeldet, das Feld zeigt wieder den gültigen Wert')
  assert.equal(zahlFeld(1.125), '1,125'); assert.equal(zahlFeld(null), '')
})
test('Keine Seite wandelt Eingaben mehr selbst um', () => {
  const sammeln = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? sammeln(path.join(d, x.name)) : [path.join(d, x.name)]))
  const treffer = sammeln('src').filter((f) => f.endsWith('.jsx')).filter((f) => /Number\([^\n]{0,60}replace\(','/.test(fs.readFileSync(f, 'utf8')))
  assert.deepEqual(treffer, [])
})
test('Preisfeld: immer zwei Nachkommastellen, nie gerundet, wieder gleich lesbar', () => {
  for (const [n, t] of [[5.5, '5,50'], [8, '8,00'], [0, '0,00'], [-12.3, '-12,30'], [1.125, '1,125'], [1234.5, '1234,50'], ['95.00', '95,00'], [null, '']]) {
    assert.equal(preisFeld(n), t); if (t) assert.equal(zahlLesen(t), Number(n))
  }
  const e = { target: { value: '5,5', defaultValue: '5,50' } }
  feldSpeichern(e, 5.5, () => assert.fail('gleicher Preis wird nicht gespeichert')); assert.equal(e.target.value, '5,50')
})
test('Ganze Zahl in Grenzen: leer bleibt leer, Vertipptes wird gemeldet', () => {
  assert.equal(ganzeZahl('', 'Nr', 1, 9), null); assert.equal(ganzeZahl(null, 'Nr', 1, 9), null); assert.equal(ganzeZahl(' 29098 ', 'Nr', 1001, 9999999), 29098); assert.equal(ganzeZahl(0, 'Nr', 0, 5), 0)
  for (const x of ['29O98', '1,5', '1.200', '-1', '0', '10', 'NaN', '1e3']) assert.throws(() => ganzeZahl(x, 'Nr', 1, 9), /Nr: Bitte eine ganze Zahl von 1 bis 9/, x)
})
test('Zahlenfeld: Scheitert das Speichern, steht wieder der gültige Wert da', async () => {
  for (const [r, soll] of [[undefined, '5'], [false, '5'], [true, '6']]) {
    const target = { value: '6', defaultValue: '5' }; await feldSpeichern({ target }, 5, async () => r); await null; assert.equal(target.value, soll, String(r))
  }
  const target = { value: '6', defaultValue: '5' }, p = feldSpeichern({ target }, 5, async () => undefined); target.value = '7'; await p; await null; assert.equal(target.value, '7', 'schon weitergetippt: nicht anfassen')
})
