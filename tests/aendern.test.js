import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { aendernMit, aenderungen, konflikte, konfliktText } from '../src/lib/aendern.js'

const alt = { id: 1, telefon: '0170', ort: 'A', ziel: null, preis: 5, saetze: [19, 7], aktiv: true }
const lauf = async (neu, jetzt, antwort, immer) => {
  const l = { geschrieben: null, frage: null }
  const r = await aendernMit({ lesen: async () => jetzt, schreiben: async (w) => { l.geschrieben = w; return { ...jetzt, ...w } } }, alt, neu, async (t) => { l.frage = t; return antwort }, immer)
  return { ...l, r }
}

test('Nur geänderte Felder; leer, null und ungültige Zahl sind dasselbe', () => {
  assert.deepEqual(aenderungen(alt, { telefon: '0170', ort: 'B', ziel: NaN, preis: 5, saetze: [19, 7], aktiv: false }), { ort: 'B', aktiv: false })
  assert.deepEqual(aenderungen(alt, { ziel: '', preis: 0, telefon: null }), { preis: 0, telefon: null })
  assert.deepEqual(aenderungen(alt, { unbekannt: null, anderes: 'x' }), { anderes: 'x' }, 'nie gesehenes Feld wird nicht geleert')
  assert.deepEqual(aenderungen(null, { a: 1, b: null }), { a: 1 })
})
test('Änderung an einem anderen Feld bleibt erhalten, ohne Rückfrage', async () => {
  const l = await lauf({ telefon: '0170', ort: 'B' }, { ...alt, telefon: '0999' }, false)
  assert.deepEqual(l.geschrieben, { ort: 'B' })
  assert.equal(l.frage, null)
  assert.equal(l.r.telefon, '0999')
})
test('Dasselbe Feld: Rückfrage mit beiden Werten; Abbrechen schreibt nichts', async () => {
  const jetzt = { ...alt, telefon: '0999' }
  const nein = await lauf({ telefon: '0111' }, jetzt, false)
  assert.equal(nein.r, false); assert.equal(nein.geschrieben, null)
  assert.match(nein.frage, /Telefon: dort „0999“, bei dir „0111“/)
  assert.deepEqual((await lauf({ telefon: '0111' }, jetzt, true)).geschrieben, { telefon: '0111' })
  assert.deepEqual(konflikte(alt, { telefon: '0999' }, jetzt), [], 'gleich geändert ist kein Streit')
})
test('Nichts geändert schreibt nichts; Zeitstempel geht nur mit einer Änderung mit; gelöschter Eintrag fällt auf', async () => {
  assert.equal((await lauf({ ort: 'A' }, alt, true, { am: 'jetzt' })).geschrieben, null)
  assert.deepEqual((await lauf({ ort: 'B' }, alt, true, { am: 'jetzt' })).geschrieben, { ort: 'B', am: 'jetzt' })
  await assert.rejects(lauf({ ort: 'B' }, undefined, true), /gibt es nicht mehr/)
})
test('Werte im Text lesbar und begrenzt', () => {
  const t = konfliktText([{ feld: 'notiz', dort: 'x'.repeat(500), hier: null }, { feld: 'naechste_hu', dort: '2026-12-01', hier: true }, { feld: 'ek_netto', dort: 1.5, hier: [19, 7] }])
  assert.ok(t.length < 400); assert.match(t, /bei dir leer/); assert.match(t, /1\.12\.2026/); assert.match(t, /„1,5“, bei dir „19, 7“/)
})
test('Formulare für bestehende Datensätze gehen über useAendern und brechen bei Nein ab', () => {
  for (const [d, n] of [['pages/Kunden.jsx', 2], ['pages/Artikel.jsx', 1], ['pages/Lieferanten.jsx', 1], ['pages/Leihwagen.jsx', 1], ['pages/Reifenhotel.jsx', 1], ['pages/Tickets.jsx', 1], ['pages/Einstellungen.jsx', 1], ['Unfallakte.jsx', 2], ['pages/Dokumente.jsx', 1], ['pages/Datenschutz.jsx', 2], ['Widerrufe.jsx', 1], ['pages/AktionKalkulation.jsx', 1], ['pages/Plan.jsx', 1]]) {
    const s = fs.readFileSync(new URL(`../src/${d}`, import.meta.url), 'utf8')
    assert.equal((s.match(/await aendern\('/g) || []).length, n, d)
    assert.ok((s.match(/if \(!r\) return false|await aendern\([^\n]*return false/g) || []).length >= n, `${d}: Abbruch`)
  }
  const p = fs.readFileSync(new URL('../src/pages/Pakete.jsx', import.meta.url), 'utf8')
  assert.ok(p.indexOf(".insert(pos.map") < p.indexOf(".delete().in('id', alte)"), 'Pakete: erst anlegen, dann löschen')
})
test('Vertippte Zahlen löschen nichts: Speichern bricht ab', async () => {
  for (const neu of [{ preis: NaN }, { ziel: NaN }, { saetze: [19, NaN] }, { saetze: { a: { b: NaN } } }]) await assert.rejects(lauf(neu, alt, true), /keine Zahl.*nichts gespeichert/)
  assert.deepEqual((await lauf({ preis: null }, alt, true)).geschrieben, { preis: null })   // bewusst geleert geht weiter
})
