import test from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument } from 'pdf-lib'
import { ARTEN, BOEGEN, FERTIGE, FORMATE, STILE, feldPlatz, naechstesFeld, vorlagenLesen, fahrzeugBereich, fahrzeugCode, formatLesen, naechster, oelsorte, passende, reifenZeilen, zeilen } from '../src/lib/etiketten.js'
import { vorlageSichern, vorlagenLaden } from '../src/lib/etikettvorlagen.js'
import { etikettenPdf } from '../src/lib/etiketten-pdf.js'
import { codeLesen } from '../src/lib/speisekarte.js'
import { fahrzeugZuCode, offenerAuftrag } from '../src/lib/fahrzeugcode.js'
import { aktuelleWartung } from '../src/lib/wartungsintervall.js'

const ID = '1a2b3c4d-5e6f-4789-8abc-def012345678'
const D = { datum: '2026-12-24', km: '120500', zusatz: '5W-30', monate: '12', abstand: '15.000', kennzeichen: 'RO-AB 456', auto: 'VW Golf VII', auftragsnr: 'AU-2026-00839', fach: '12', text: 'Achtung\nSitz ausgebaut', firma: { name: 'Muster KFZ', telefon: '08051 1234' } }

test('QR im Auto: kurze Kennung ohne Kundendaten, auch vom Scanner mit falscher Tastatur lesbar', () => {
  assert.equal(fahrzeugCode(ID), 'F-1A2B3C4D5E6F')
  assert.deepEqual(codeLesen('Fß1a2b3c4d5e6f'), { art: 'fahrzeug', code: 'F-1A2B3C4D5E6F' })
  const [von, bis] = fahrzeugBereich('F-1A2B3C4D5E6F'); assert.ok(von <= ID && ID <= bis)
  for (const x of ['F-123', 'F-1A2B3C4D5E6G', 'F-1A2B3C4D5E6F7', '']) assert.equal(fahrzeugBereich(x), null)
  assert.equal(codeLesen('F-026.400').art, 'artikel')
  // Codes, die bis Stand 536 aus der Kundenakte kamen, führen weiter genau zu diesem Auto
  assert.deepEqual(fahrzeugBereich(`werkstatt:fz:${ID}`), [ID, ID]); assert.equal(codeLesen(`werkstatt:fz:${ID}`).art, 'fahrzeug')
})
test('Nächster Termin: rechnet richtig, rät nichts und nennt Fehler', () => {
  assert.deepEqual(naechster(D), { am: '2027-12-24', km: 135500 })
  assert.equal(naechster({ ...D, monate: '', abstand: '' }), null)
  assert.throws(() => naechster({ ...D, km: '' }), /km-Stand/); assert.throws(() => naechster({ ...D, km: 'abc' }), /keine Zahl/); assert.throws(() => naechster({ ...D, monate: '999' }), /Monate/)
  const t = zeilen('oel', D).map((z) => z.t).join('|')
  assert.equal(t, 'Ölwechsel|24.12.2026 · 120.500 km|5W-30|Nächstes Mal|12/2027 oder 135.500 km|Muster KFZ · 08051 1234')
  assert.ok(!/Nächstes/.test(zeilen('oel', { ...D, monate: '', abstand: '' }).map((z) => z.t).join()))
})
test('Vorschläge kommen aus dem, was am Auto gemacht wurde', () => {
  assert.deepEqual(passende([{ bezeichnung: 'Motoröl 5W30 Longlife' }, { bezeichnung: 'Bremsflüssigkeit wechseln' }]), ['oel', 'bremse'])
  assert.deepEqual(passende([{ bezeichnung: 'Stoßdämpfer' }]), [])
  assert.equal(oelsorte([{ bezeichnung: 'Öl 5W30' }, { bezeichnung: 'Öl 5W-30' }]), '5W-30'); assert.equal(oelsorte([{ bezeichnung: '5W-30' }, { bezeichnung: '0W-20' }]), '')
})
test('Jeder Zettel lässt sich auf jeder Rolle drucken, die Seite ist genau so groß wie das Etikett', async () => {
  for (const wert of [...FORMATE.map(([w]) => w), '25x15', '30x60', '210x297']) {
    const g = formatLesen(wert)
    const pdf = await etikettenPdf([...Object.keys(ARTEN).map((a) => ({ zeilen: zeilen(a, D), qr: a === 'frei' ? null : fahrzeugCode(ID) })), { zeilen: zeilen('frei', { text: 'Ein sehr langer Text ohne Ende '.repeat(10) }), anzahl: 3 }], g)
    const s = (await PDFDocument.load(pdf)).getPages()
    assert.equal(s.length, Object.keys(ARTEN).length + 3, wert)
    for (const p of s) { assert.ok(Math.abs(p.getWidth() / 72 * 25.4 - g.b) < .01); assert.ok(Math.abs(p.getHeight() / 72 * 25.4 - g.h) < .01) }
  }
  for (const x of ['', '62', '5x5', '999x20', 'axb']) assert.equal(formatLesen(x), null)
  assert.equal(formatLesen(' 62 × 29 ').wert, '62x29')
  assert.equal(reifenZeilen({ einlagerungsnr: 'EL-1', lagerplatz: 'R2-03', saison: 'winter' }, {}).length, 4)
})
test('Nach dem Halterwechsel führt der alte Aufkleber zum heutigen Eintrag', async () => {
  const q = (x) => Promise.resolve(x)
  const db = (alt, neu) => ({ from: () => { let fin = false; const b = { select: () => b, gte: () => b, lte: () => b, eq: (k) => { if (k === 'fin') fin = true; return b }, limit: () => (fin ? neu : alt) }; return b } })
  const alt = { id: ID, fin: 'W', aktiv: false }, neu = { id: 'neu', fin: 'W', aktiv: true }, c = fahrzeugCode(ID)
  assert.equal((await fahrzeugZuCode(db([alt], [neu]), q, c)).id, 'neu')
  assert.equal((await fahrzeugZuCode(db([alt], []), q, c)).id, ID)
  assert.equal((await fahrzeugZuCode(db([{ ...alt, aktiv: true }], [neu]), q, c)).id, ID)
  await assert.rejects(fahrzeugZuCode(db([], []), q, c), /kein Auto/); assert.equal(await fahrzeugZuCode(null, q, 'AU-1'), null)
  assert.equal(offenerAuftrag([{ id: 1, fahrzeug_id: 'a', status: 'angenommen' }, { id: 2, fahrzeug_id: 'a', status: 'in_arbeit' }], 'a').id, 2); assert.equal(offenerAuftrag([], 'a'), null)
})
test('Nächste Wartung: je Arbeit zählt nur der neueste Eintrag', () => {
  const l = aktuelleWartung([{ arbeit: 'Ölwechsel', faellig_am: '2026-01-01', erstellt_am: '1' }, { arbeit: 'ölwechsel ', faellig_am: '2027-01-01', erstellt_am: '2' }, { arbeit: 'Klima', faellig_km: 5, erstellt_am: '1' }])
  assert.deepEqual(l.map((x) => x.faellig_am || x.faellig_km), ['2027-01-01', 5])
})
test('Bögen: jedes Feld liegt ganz auf dem A4-Blatt, keins überlappt, angefangene Bögen gehen weiter', async () => {
  for (const [wert, o] of Object.entries(BOEGEN)) {
    const g = formatLesen(wert), max = o.spalten * o.reihen, plaetze = Array.from({ length: max }, (_, n) => feldPlatz(o, n))
    assert.match(o.name, new RegExp(`\\b${max} Stück`))
    for (const [i, p] of plaetze.entries()) {
      assert.ok(p.x > -.01 && p.y > -.01 && p.x + o.b < 210.01 && p.y + o.h < 297.01, `${wert} Feld ${i + 1}`)
      for (const r of plaetze.slice(i + 1)) assert.ok(Math.abs(p.x - r.x) > o.b - .01 || Math.abs(p.y - r.y) > o.h - .01, `${wert} überlappt`)
    }
    const seiten = async (anzahl, abFeld) => (await PDFDocument.load(await etikettenPdf([{ zeilen: zeilen('oel', D), qr: fahrzeugCode(ID), anzahl }], g, 'x', { abFeld }))).getPages()
    const s = await seiten(max, 1); assert.equal(s.length, 1); assert.ok(Math.abs(s[0].getWidth() / 72 * 25.4 - 210) < .01)
    assert.equal((await seiten(1, max)).length, 1); assert.equal((await seiten(2, max)).length, 2)
    assert.equal(naechstesFeld(o, max, 1), 1); assert.equal(naechstesFeld(o, 1, 3), 4)
  }
  assert.equal(formatLesen('a4-99'), null); assert.equal(formatLesen('constructor'), null)
})
test('Gestaltungen: gleiche Angaben, nichts erfunden', () => {
  const text = (stil, d = D) => zeilen('oel', d, stil).map((z) => z.t).join('|')
  for (const [stil] of STILE) { assert.match(text(stil), /12\/2027/); assert.match(text(stil), /135\.500 km/); assert.match(text(stil), /24\.12\.2026/); assert.doesNotMatch(text(stil, { ...D, monate: '', abstand: '' }), /Nächstes|fällig/) }
  assert.equal(zeilen('oel', D, 'balken')[0].balken, true)
})
test('Eigene Vorlagen: Platzhalter, große Zeilen, Tippfehler werden genannt', () => {
  const t = (text, d = D) => zeilen('frei', { ...d, text })
  assert.deepEqual(t('Teil\n# {kennzeichen}').map((z) => [z.t, z.fett]), [['Teil', false], ['RO-AB 456', true]])
  assert.deepEqual(t('Teil\nzweite').map((z) => z.fett), [true, false])
  assert.deepEqual(t('Teil\nFach {Fach}', { ...D, fach: '' }).map((z) => z.t), ['Teil'])   // keine halbe Zeile
  assert.throws(() => t('{Kenzeichen}'), /\{Kenzeichen\} gibt es nicht/)
  assert.equal(t('{km} {Firma} {Telefon} {Datum}')[0].t, '120.500 km Muster KFZ 08051 1234 24.12.2026')
  for (const [name, text] of FERTIGE) assert.ok(t(text).length >= 2, name)
  assert.deepEqual(vorlagenLesen([null, { name: ' A ', text: 'x', format: 'quatsch', qr: 1 }, { name: '', text: 'x' }, { name: 'B' }]), [{ name: 'A', text: 'x', qr: false, format: null }])
  assert.deepEqual(vorlagenLesen('kaputt'), [])
})
test('Eigene Vorlagen: gemeinsam, ohne Tabelle auf dem Gerät, alte ziehen beim Speichern um', async () => {
  const ablage = (l) => { let x = l; return { lesen: () => x, schreiben: (n) => { x = n } } }
  const db = (antwort) => { const rufe = []; const b = new Proxy({}, { get: (_, k) => (k === 'then' ? (ja) => ja(antwort(rufe)) : (...a) => { rufe.push([k, ...a]); return b }) }); return { rufe, from: (t) => { rufe.push(['from', t]); return b } } }
  const hier = ablage([{ name: 'Alt', text: 'a' }, { name: 'radlager', text: 'veraltet' }])
  // Tabelle fehlt noch: alles wie bisher
  const ohne = db(() => ({ data: null, error: { code: 'PGRST205', message: 'x' } })), s1 = await vorlagenLaden(ohne, hier)
  assert.equal(s1.gemeinsam, false); assert.equal(s1.liste.length, 2)
  await vorlageSichern(ohne, hier, s1, { name: 'Neu', text: 'n', qr: true, format: '62x29' }); assert.equal(hier.lesen().length, 3)
  // Ein anderer Fehler darf nicht als „keine Tabelle“ gelten, sonst speicherte die App still am Betrieb vorbei
  await assert.rejects(vorlagenLaden(db(() => ({ data: null, error: { message: 'Failed to fetch' } })), hier), /Failed to fetch/)
  // Tabelle da: gleiche Namen zählen aus der Datenbank
  const mit = db(() => ({ data: [{ id: '1', name: 'Radlager', text: 'gemeinsam', qr: false, format: null }], error: null })), s2 = await vorlagenLaden(mit, hier)
  assert.deepEqual(s2.liste.map((v) => [v.name, !!v.hier]), [['Alt', true], ['Neu', true], ['Radlager', false]])
  await vorlageSichern(mit, hier, s2, { name: 'Alt', text: 'a', qr: false, format: null })
  assert.ok(mit.rufe.some(([k, v]) => k === 'insert' && v.name === 'Alt')); assert.ok(!hier.lesen().some((v) => v.name === 'Alt'))
  await vorlageSichern(mit, hier, s2, { name: 'RADLAGER', text: 'z', qr: false, format: null }); assert.ok(mit.rufe.some(([k, a, b]) => k === 'eq' && a === 'id' && b === '1'))
  await assert.rejects(vorlageSichern(db(() => ({ data: null, error: { code: '23505' } })), hier, s2, { name: 'Neu', text: 'n' }), /jemand anders/); assert.ok(hier.lesen().some((v) => v.name === 'Neu'))
  await assert.rejects(vorlageSichern(db(() => ({ data: [], error: null })), hier, s2, { name: 'Radlager', text: 'n' }), /gelöscht/)
})
