import { test } from 'node:test'
import assert from 'node:assert/strict'
import { finPruefziffer } from '../src/lib/eingabe.js'
import { abstand, fehltWas, finBestaetigt, luecken, ohneFeldnamen, scheinAusWoertern, vereinen } from '../src/lib/schein-lesen.js'
import { pruefeSchein } from '../src/lib/fahrzeugschein.js'
import { randFrei, schraeglage, schriftHervorheben } from '../src/lib/schein-bild.js'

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
  [1420, 707, '10', 1], [1050, 777, 'P.1', 1], [1100, 770, '2979'], [1050, 847, '22', 1], [1100, 840, 'ZU 15.1:AUCH'], [1100, 890, '225/45R17'],
  [1950, 67, 'L', 1], [1950, 127, 'P.2/P.4', 1], [2080, 120, '272/06500'], [2300, 127, 'T', 1], [2340, 120, '25O'], [1950, 187, 'F.1', 1], [2000, 180, '1995'], [1950, 247, '15.1', 1], [2020, 240, '245/35ZR19'], [1950, 307, 'G', 1], [2000, 300, 'QUATSCH'],
]
const SOLL = { kennzeichen: 'RO-AB 123E', halter_nachname: 'MÜLLER', halter_vorname: 'ANNA MARIA', strasse: 'AM HANG 4 A', plz: '83093', ort: 'BAD ENDORF', naechste_hu: '2027-11-30', erstzulassung: '2018-03-01', hsn: '0005', tsn: 'CJE', fin: FIN, marke: 'BMW', modell: 'M2 COUPE', kraftstoff: 'SUPER PLUS',
  '2.2+': '000391', 3: '9', 'D.2': 'M390 1J91', I: '2019-03-01', 10: '0001', 'P.1': '2979', 22: 'ZU 15.1:AUCH 225/45R17', L: '2', 'P.2/P.4': '272/06500', T: '250', 'F.1': '1995', '15.1': '245/35ZR19' }   // G „QUATSCH“ passt nicht zum Feld

test('Fahrzeugschein: alle Felder, gerade und schief fotografiert', () => {
  for (const schief of [0, 0.03, -0.03]) {
    const r = scheinAusWoertern(woerter(MUSTER, schief))
    assert.equal(finPruefziffer(FIN), '9')
    assert.deepEqual({ ...r.roh }, SOLL, `schief ${schief}`)
    assert.deepEqual(r.unsicher, [])
    assert.equal(r.finZeile, null)
  }
})
test('Feldname unlesbar: Leistung, Farbe und Genehmigung an der Form erkannt, immer gelb', () => {
  const ohne = [...MUSTER.filter((z) => z[2] !== 'P.2/P.4'), [2000, 360, 'BLAU'], [2000, 420, 'E1*2007/46*0627*15']]
  const r = scheinAusWoertern(woerter(ohne))
  assert.equal(r.roh['P.2/P.4'], '272/06500'); assert.equal(r.roh.R, 'BLAU'); assert.equal(r.roh.K, 'E1*2007/46*0627*15')
  assert.deepEqual([...r.unsicher].sort(), ['K', 'P.2/P.4', 'R'])
  // Zwei verschiedene Farben: lieber leer als geraten
  assert.equal(scheinAusWoertern(woerter([...ohne, [2000, 480, 'ROT']])).roh.R, undefined)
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

test('Schräglage: aus der Hand fotografiert, quer und hochkant', () => {
  const B = 900, H = 700
  const bild = (grad) => {
    const d = new Uint8ClampedArray(B * H * 4).fill(255), c = Math.cos(grad * Math.PI / 180), s = Math.sin(grad * Math.PI / 180)
    for (let zeile = -6; zeile <= 6; zeile++) for (let u = -260; u < 260; u += 0.5) for (let v = 0; v < 9; v++) {
      if (Math.floor(u / 7) % 3 === 0) continue                       // Lücken zwischen den Buchstaben
      const a = Math.round(B / 2 + u * c - (zeile * 38 + v) * s), b = Math.round(H / 2 + u * s + (zeile * 38 + v) * c)
      const i = (b * B + a) * 4; d[i] = d[i + 1] = d[i + 2] = 0
    }
    return d
  }
  for (const g of [0, 3, -4, 6, 10, -12]) assert.ok(Math.abs(schraeglage(bild(g), B, H) - g) <= 0.5, `${g}° → ${schraeglage(bild(g), B, H)}`)
  assert.ok(Math.abs(schraeglage(bild(94), B, H) - 4) <= 0.5)
  assert.equal(schraeglage(new Uint8ClampedArray(B * H * 4).fill(255), B, H), 0)
})
test('Zwei Lesungen: Lücken füllen, Widerspruch immer gelb, geprüfte FIN gewinnt', () => {
  const r = vereinen({ roh: { fin: 'A', ort: 'PRIEN', plz: '83209', T: '250' }, unsicher: ['fin', 'plz'], finZeile: {} }, { roh: { fin: 'B', ort: 'PRlEN', plz: '83209', R: 'BLAU' }, unsicher: ['R'], finZeile: null })
  assert.deepEqual(r.roh, { fin: 'B', ort: 'PRIEN', plz: '83209', T: '250', R: 'BLAU' })
  assert.deepEqual(r.unsicher.sort(), ['R', 'T', 'ort']); assert.equal(r.finZeile, null)
})
test('Halb gelesenes Kennzeichen und Schnipsel werden kein Name', () => {
  const r = scheinAusWoertern(woerter(MUSTER.map((z) => (z[2] === 'RO-AB 123E' ? [z[0], z[1], 'AB 500'] : z[2] === 'MÜLLER' ? [z[0] - 60, z[1], 'ci MÜLLER'] : z))))
  assert.equal(r.roh.halter_nachname, 'MÜLLER'); assert.equal(r.roh.halter_vorname, 'ANNA MARIA')
  for (const s of ['Ci', '7”', 'cı2']) assert.equal(scheinAusWoertern(woerter(MUSTER.map((z) => (z[2] === 'MÜLLER' ? [z[0] - 60, z[1], `${s} MÜLLER`] : z)))).roh.halter_nachname, 'MÜLLER', s)
})

test('Feldname nicht gelesen: genau diese Stellen werden nachgelesen, der Tisch nebenan nicht', () => {
  const alle = woerter(MUSTER), ohne = woerter([...MUSTER.filter((z) => z[2] !== 'F.1'), [4000, 300, 'BRETT']])
  const stellen = (w) => ohneFeldnamen(w, scheinAusWoertern(w).mass), da = (s) => s.x0 < 1975 && s.x1 > 1975 && s.y0 < 194 && s.y1 > 194
  assert.equal(stellen(alle).some(da), false); assert.equal(stellen(ohne).filter(da).length, 1)
  assert.ok(stellen(ohne).every((s) => s.x1 < 3000))
})
test('Falzlinie verschwindet, frei stehende Schrift bleibt', () => {
  const d = new Uint8ClampedArray(20 * 10 * 4).fill(255), setz = (x, y) => { d[(y * 20 + x) * 4] = 0 }
  for (let y = 0; y < 10; y++) setz(3, y)
  setz(12, 5); setz(13, 5); randFrei(d, 20, 10)
  assert.equal(d[(5 * 20 + 3) * 4], 255); assert.equal(d[(5 * 20 + 12) * 4], 0)
})

test('Weitere Lesung füllt nur Lücken und markiert sie zum Prüfen', () => {
  const a = { roh: { kennzeichen: 'TS-AB 500', fin: 'X' }, unsicher: [], finZeile: 1 }
  const r = luecken(a, { roh: { kennzeichen: 'S-AB 500', 'F.1': '1780', plz: '' }, unsicher: [] })
  assert.deepEqual(r.roh, { kennzeichen: 'TS-AB 500', fin: 'X', 'F.1': '1780' }); assert.deepEqual(r.unsicher, ['F.1']); assert.equal(r.finZeile, 1)
  assert.equal(fehltWas(a), true)
})
