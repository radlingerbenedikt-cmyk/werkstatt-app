import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { VORLAGE, aktuellesAuto, autoFinden, buehnenCode, codeLesen, fehlende, freieNummer, ohneZusatz, scannerErkennung } from '../src/lib/speisekarte.js'
import { code128 } from '../src/lib/code128.js'
import { speisekartePdf } from '../src/lib/speisekarte-pdf.js'
const { BitArray, Code128Reader } = createRequire(import.meta.url)('@zxing/library')

test('Strichcodes sind mit einem echten Leser lesbar', () => {
  const lesen = (text) => {
    const rand = 20, l = code128(text), bits = new BitArray(l.reduce((a, b) => a + b, 0) + 2 * rand)
    let x = rand
    l.forEach((n, i) => { for (let j = 0; j < n; j++) { if (i % 2 === 0) bits.set(x); x++ } })
    return new Code128Reader().decodeRow(0, bits, new Map()).getText()
  }
  for (const c of ['S-1', 'S-70', 'AU-2026-00839', 'B-1A2B3C4D', 'X-WEG', 'X-PROBE-YZ', 'OEL-5W30 ~!']) assert.equal(lesen(c), c)
  assert.throws(() => code128('Öl')); assert.throws(() => code128(''))
})
test('Codes lesen: Karte, Auto, Befehl, Artikel; falsch eingestellter Scanner', () => {
  assert.deepEqual(codeLesen(' s-012 '), { art: 'karte', nr: 12, code: 'S-12' })
  assert.deepEqual(codeLesen('70'), { art: 'karte', nr: 70, code: '70' })
  assert.equal(codeLesen('Sß12').nr, 12)
  assert.equal(codeLesen('4006633374705').art, 'artikel')
  assert.equal(codeLesen('au-2026-00839').nr, 'AU-2026-00839')
  assert.equal(codeLesen('X-WEG').was, 'WEG')
  assert.equal(codeLesen('X-PROBE-YZ').ok, true); assert.equal(codeLesen('XßPROBEßZY').ok, false); assert.equal(codeLesen('XßPROBEßYZ').ok, false)
  assert.equal(codeLesen('  '), null)
})
test('Auto über Bühne, Auftrag oder Kennzeichen, nie auf Verdacht', () => {
  const b = [{ id: '1a2b3c4d-0000', name: 'Bühne 1' }, { id: '2a2b3c4d-0000', name: 'Bühne 2' }]
  const a = [{ id: 'x', auftragsnr: 'AU-2026-1', status: 'in_arbeit', buehne_id: b[0].id, fahrzeug: { kennzeichen: 'RO-MM 123' } }, { id: 'y', auftragsnr: 'AU-2026-2', status: 'angenommen', buehne_id: b[0].id, da_seit: 'z', fahrzeug: { kennzeichen: 'RO-X 2' } },
    { id: 'z', auftragsnr: 'AU-2026-3', status: 'angenommen', buehne_id: b[1].id, fahrzeug: { kennzeichen: 'RO-X 3' } }]
  const f = (c, l = a) => autoFinden(codeLesen(c), l, b)
  assert.equal(f(buehnenCode(b[0])).id, 'x')                       // das Auto in Arbeit, nicht das wartende
  assert.throws(() => f(buehnenCode(b[1])), /steht kein Auto/)     // erst geplant, noch nicht da
  assert.throws(() => f(buehnenCode(b[0]), [a[0], { ...a[1], status: 'in_arbeit' }]), /mehrere/)
  assert.throws(() => f('B-FFFFFFFF'), /neuen Aufkleber/); assert.throws(() => f('AU-2020-9'), /Kein offener/)
  assert.equal(f('romm123').id, 'x'); assert.equal(f('OEL-5W30'), null)
})
test('Aktuelles Auto: zuletzt gewählt gewinnt, dann eingestempelt', () => {
  assert.equal(aktuellesAuto({ gescannt: { id: 'a', seit: 2 }, seite: { id: 'b', seit: 1 }, stempel: 'c' }).id, 'a')
  assert.equal(aktuellesAuto({ gescannt: { id: 'a', seit: 2 }, seite: { id: 'b', seit: 3 }, stempel: 'c' }).id, 'b')
  assert.equal(aktuellesAuto({ stempel: 'c' }).quelle, 'eingestempelt'); assert.equal(aktuellesAuto({}), null)
})
test('Handscanner erkennen, Tippen nicht', () => {
  const tippe = (text, takt) => { const f = scannerErkennung(); let t = 1000, r = null; for (const c of [...text, 'Enter']) r = f(c, t += takt); return r }
  assert.equal(tippe('S-12', 15), 'S-12'); assert.equal(tippe('S-12', 200), null); assert.equal(tippe('a', 10), null)
})
test('Vorlage: Nummern eindeutig, fehlende und freie Nummern', async () => {
  assert.equal(new Set(VORLAGE.map((v) => v[0])).size, VORLAGE.length)
  assert.equal(fehlende([{ nr: 1, name: 'x' }, { nr: null, name: ' klimaservice ' }]).length, VORLAGE.length - 2)
  assert.equal(freieNummer([{ nr: 40 }, { nr: 41 }], 'erschwernis'), 42)
  const pdf = await speisekartePdf({ pakete: VORLAGE.map(([nr, gruppe, name]) => ({ nr, gruppe, name })), buehnen: [{ id: '1a2b3c4d-0', name: 'Bühne 1' }], artikel: [{ artikelnr: 'Ö1', bezeichnung: 'geht nicht' }] })
  assert.equal(new TextDecoder().decode(pdf.slice(0, 5)), '%PDF-')
  await assert.rejects(speisekartePdf({}), /Nichts zum Drucken/)
})
test('Erinnerung nur, wenn keine Kleinigkeit im Auftrag steht', () => {
  const karte = [{ gruppe: 'arbeit', name: 'Ölwechsel' }, { gruppe: 'kleinigkeit', name: 'Wasserablauf gereinigt' }]
  assert.equal(ohneZusatz(karte, [{ bezeichnung: 'Ölwechsel' }]), true)
  assert.equal(ohneZusatz(karte, [{ bezeichnung: ' wasserablauf gereinigt' }]), false)
  assert.equal(ohneZusatz([karte[0]], []), false); assert.equal(ohneZusatz(karte, null), true)
})
