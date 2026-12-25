import { test } from 'node:test'
import assert from 'node:assert/strict'
import { finPruefziffer } from '../src/lib/eingabe.js'
import { abstand, finBestaetigt, scheinAusWoertern } from '../src/lib/schein-lesen.js'
import { pruefeSchein } from '../src/lib/fahrzeugschein.js'
import { schriftHervorheben } from '../src/lib/schein-bild.js'

const FIN = 'WBS1H9100JV123456'
/** Zeilen [x, y, Text, klein?] → Wörter wie aus der Texterkennung; schief kippt das Foto */
const woerter = (zeilen, schief = 0) => zeilen.flatMap(([x, y, t, klein]) => {
  const b = klein ? 9 : 20, h = klein ? 13 : 28
  let a = x
  return t.split(' ').map((text) => { const x0 = a, x1 = a + text.length * b; a = x1 + b; const y0 = y + schief * x0; return { text, conf: 92, x0, x1, y0, y1: y0 + h } })
})
const MUSTER = [
  [200, 60, 'Zulassungsbescheinigung Teil', 1], [200, 200, 'Amtliches Kennzeichen', 1], [200, 232, 'A', 1], [300, 225, 'RO-AB 123E'],
  [200, 312, 'C.1.1', 1], [300, 305, 'MÜLLER'], [200, 400, 'Vorname(n)', 1], [300, 415, 'ANNA MARIA'], [200, 527, 'C.1.3', 1], [300, 520, 'AM HANG 4 A'], [300, 575, '83093 BAD ENDORF'],
  [200, 660, 'Nächste HU (Monat und Jahr)', 1], [300, 690, '11/2027'], [300, 800, '01.03.2019'],
  [1050, 67, 'B', 1], [1100, 60, '01.03.2018'], [1400, 67, '2.1', 1], [1450, 60, '0005'], [1560, 67, '2.2', 1], [1620, 60, 'CJE000391'],
  [1100, 120, 'M1'], [1100, 180, FIN], [1700, 187, '3', 1], [1740, 180, finPruefziffer(FIN)], [1050, 247, 'D.1', 1], [1100, 240, 'BMW'], [1050, 307, 'D.2', 1], [1100, 300, 'M390'], [1100, 350, '1J91'],
  [1050, 417, 'D.3', 1], [1100, 410, 'M2 COUPE'], [1100, 470, 'BMW M GMBH'], [1100, 530, 'FZ.Z.PERS.BEF.B. 8 SPL.'], [1100, 700, 'SUPER PLUS'], [1500, 700, '0001'], [2000, 60, '2'],
]
const SOLL = { kennzeichen: 'RO-AB 123E', halter_nachname: 'MÜLLER', halter_vorname: 'ANNA MARIA', strasse: 'AM HANG 4 A', plz: '83093', ort: 'BAD ENDORF', naechste_hu: '2027-11-30', erstzulassung: '2018-03-01', hsn: '0005', tsn: 'CJE', fin: FIN, marke: 'BMW', modell: 'M2 COUPE', kraftstoff: 'SUPER PLUS' }

test('Fahrzeugschein: alle Felder, gerade und schief fotografiert', () => {
  for (const schief of [0, 0.03, -0.03]) {
    const r = scheinAusWoertern(woerter(MUSTER, schief))
    assert.deepEqual({ ...r.roh }, SOLL, `schief ${schief}`)
    assert.deepEqual(r.unsicher, [])
    assert.equal(r.finZeile, null)
  }
})
test('Falsche oder fehlende Prüfziffer: FIN bleibt gelb und wird nochmal gelesen', () => {
  const ohne = MUSTER.filter(([x, y]) => !(x === 1740 && y === 180))
  const r = scheinAusWoertern(woerter(ohne))
  assert.equal(r.roh.fin, FIN); assert.ok(r.unsicher.includes('fin')); assert.ok(r.finZeile)
  const falsch = scheinAusWoertern(woerter(MUSTER.map((z) => (z[2] === FIN ? [z[0], z[1], FIN.replace('H9', 'H8')] : z))))
  assert.ok(falsch.unsicher.includes('fin'))
  assert.equal(finBestaetigt(`E ${FIN} 3 ${finPruefziffer(FIN)}`), FIN)
  assert.equal(finBestaetigt(FIN.replace('H9', 'H8') + ' 3 ' + finPruefziffer(FIN)), null)
})
test('Buchstaben statt Ziffern, Flecken am Rand, Firma statt Person', () => {
  const r = scheinAusWoertern(woerter(MUSTER.filter((z) => z[2] !== 'ANNA MARIA').map((z) => (z[2] === '0005' ? [z[0], z[1], 'OOO5'] : z[2] === 'MÜLLER' ? [z[0], z[1], '"MÜLLER GMBH'] : z[2] === '01.03.2018' ? [z[0], z[1], 'O1.O3.2O18'] : z))))
  assert.equal(r.roh.hsn, '0005'); assert.ok(r.unsicher.includes('hsn'))
  assert.equal(r.roh.erstzulassung, '2018-03-01')
  assert.equal(r.roh.halter_firma, 'MÜLLER GMBH'); assert.equal(r.roh.halter_nachname, undefined)
})
test('Kein Fahrzeugschein: nichts gefunden statt geraten', () => {
  assert.equal(scheinAusWoertern([]).gefunden, false)
  assert.equal(scheinAusWoertern(woerter([[0, 0, 'Lieferschein 4711'], [0, 60, 'ROSENHEIMERSTR118']])).gefunden, false)
})
test('Unsichere Felder kommen mit ihren App-Namen an', () => {
  const r = pruefeSchein(SOLL, [], ['halter_nachname', 'fin'])
  assert.deepEqual(r.unsicher, ['nachname', 'fin']); assert.equal(r.felder.nachname, 'MÜLLER')
  assert.deepEqual(pruefeSchein(SOLL).unsicher, [])
})
test('Bild: Schatten weg, Schrift bleibt', () => {
  const b = 400, h = 200, d = new Uint8ClampedArray(b * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) { const papier = 230 - x * 0.35, v = y > 95 && y < 105 && x % 20 < 4 ? papier * 0.2 : papier; d.fill(v, (y * b + x) * 4, (y * b + x) * 4 + 3) }
  schriftHervorheben(d, b, h)
  const p = (x, y) => d[(y * b + x) * 4]
  assert.ok(p(10, 50) > 240 && p(390, 50) > 240); assert.ok(p(21, 100) < 40 && p(381, 100) < 40)
  assert.equal(abstand('DIESEL', 'D1ESEL'), 1)
})
