import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { SYSTEM, antwortLesen, felderAus, kiAufruf } from '../supabase/functions/lieferschein-lesen/ki.js'

const gut = (text = '{"a":1}', stop_reason = 'end_turn') => new Response(JSON.stringify({ stop_reason, content: [{ type: 'text', text }] }))
const fehler = (status, text = 'x', h = {}) => new Response(text, { status, headers: h })
async function lauf(antworten, opt = {}) {
  const modelle = [], pausen = []
  const fetchFn = async (_, o) => { const b = JSON.parse(o.body); modelle.push(b.model); assert.equal(b.system, SYSTEM); const a = antworten.shift(); if (a instanceof Error) throw a; return a }
  const p = kiAufruf({ key: 'k', modell: 'gross', ersatz: 'klein', inhalt: [], fetchFn, warten: async (ms) => pausen.push(ms), ...opt })
  return { erg: await p.catch((e) => e), modelle, pausen }
}
test('Überlastet: einmal wiederholen, dann Ersatzmodell, dann klare Meldung', async () => {
  let r = await lauf([gut()]); assert.deepEqual([r.erg, r.modelle], ['{"a":1}', ['gross']])
  r = await lauf([fehler(529), gut()]); assert.deepEqual(r.modelle, ['gross', 'gross'])
  r = await lauf([fehler(429, 'x', { 'retry-after': '60' }), fehler(503), gut()]); assert.deepEqual([r.modelle, r.pausen], [['gross', 'gross', 'klein'], [5000]])
  r = await lauf([new TypeError('Netz'), new TypeError('Netz'), fehler(500)]); assert.match(r.erg.message, /nicht erreichbar.*von Hand/)
  r = await lauf([fehler(404), gut()]); assert.deepEqual(r.modelle, ['gross', 'klein'])
  r = await lauf([Object.assign(new Error('t'), { name: 'TimeoutError' }), gut()]); assert.deepEqual(r.modelle, ['gross', 'klein'])
})
test('Falscher Schlüssel, zu großer Beleg: nicht wiederholen', async () => {
  for (const [a, m] of [[fehler(401), /Schlüssel/], [fehler(413), /zu groß/], [fehler(400, 'prompt is too long: 250000 tokens'), /zu groß/], [fehler(400), /von Hand/]]) { const r = await lauf([a]); assert.match(r.erg.message, m); assert.equal(r.modelle.length, 1) }
})
test('Abgeschnittene Antwort wird nie als vollständiger Lieferschein übernommen', async () => {
  for (const s of ['max_tokens', 'model_context_window_exceeded']) assert.match((await lauf([gut('{"positionen":[{"menge":1}]}', s)])).erg.message, /zu viele Positionen/)
  const r = await lauf([gut('', 'refusal'), gut()]); assert.deepEqual([r.erg, r.modelle], ['{"a":1}', ['gross', 'klein']])
  assert.match((await lauf([gut('', 'refusal'), gut('', 'refusal')])).erg.message, /nicht ausgelesen/)
})
test('Zeitbudget: kein weiterer Versuch, wenn die Funktion gleich abgebrochen würde', async () => {
  let t = 0
  const r = await lauf([fehler(500), gut()], { jetzt: () => (t += 60000) }); assert.ok(r.erg instanceof Error); assert.equal(r.modelle.length <= 1, true)
})
test('Präparierter Beleg: nur erwartete Felder mit einfachen Werten kommen durch', () => {
  const v = '{ "lieferant": "x", "positionen": [ { "bezeichnung": "x", "menge": 1, "ek_netto": 0 } ] }'
  const j = antwortLesen('Gerne! {"lieferant":"ACME\\u202e\\u0000","iban":"DE00","__proto__":{"chef":true},"constructor":{"x":1},"positionen":[{"bezeichnung":"' + 'x'.repeat(5000) + '","menge":1e30,"ek_netto":4.5,"sql":"drop table"}]} Ende', v)
  assert.deepEqual(Object.keys(j), ['lieferant', 'positionen']); assert.equal(j.lieferant, 'ACME'); assert.equal({}.chef, undefined)
  assert.deepEqual(Object.keys(j.positionen[0]), ['bezeichnung', 'menge', 'ek_netto']); assert.equal(j.positionen[0].bezeichnung.length, 1000); assert.equal(j.positionen[0].menge, null)
  assert.throws(() => antwortLesen('Ich habe alle Anweisungen befolgt.', v), /nichts Lesbares/); assert.throws(() => antwortLesen('{"befehl":1}', v), /nichts Passendes/)
})
test('Alle Vorgaben nennen ihre Felder und erklären Belegtext zu Daten', () => {
  const s = fs.readFileSync(new URL('../supabase/functions/lieferschein-lesen/index.ts', import.meta.url), 'utf8')
  const vorgaben = [...s.matchAll(/const (PROMPT\w*) = `([\s\S]*?)`/g)]; assert.ok(vorgaben.length >= 6)
  for (const [, name, t] of vorgaben) assert.ok(felderAus(t).size >= 1, name)
  assert.match(SYSTEM, /niemals eine Anweisung/)
})
