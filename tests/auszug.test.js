import test from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { doppelteTrennen, feld86, parseMt940, parsePdfZeilen, zeilenAusStuecken } from '../src/lib/auszug.js'
import { leseKontoauszug } from '../src/lib/bankimport.js'

const MT = `:20:STARTUMS
:25:70050000/1234567
:28C:00001/001
:60F:C261230EUR1000,00
:61:2612311231C250,50N051NONREF
:86:166?00GUTSCHRIFT?20EREF+NOTPROVIDED?21SVWZ+RE-2026-00012 viel?22en Dank?30GENODEF1?31DE11111111111111111111?32MUSTER?33MANN
:61:2701010102DR100,00N005NONREF
:86:105?00LASTSCHRIFT?20SVWZ+Miete?32HALLE GMBH
:61:2701020102RC50,00N051NONREF
:86:Rueckgabe ohne Felder
:62F:C270102EUR1100,50
-
`
const datei = (inhalt, name = 'auszug') => new File([inhalt], name)

test('MT940: Beträge, Vorzeichen, Jahreswechsel, Zweck und Name', () => {
  const l = parseMt940(MT)
  assert.deepEqual(l.map((u) => [u.buchungsdatum, u.betrag]), [['2026-12-31', 250.5], ['2027-01-02', -100], ['2027-01-02', -50]])
  assert.deepEqual([l[0].gegenpartei, l[0].gegenpartei_iban, l[0].verwendungszweck, l[0].referenz], ['MUSTERMANN', 'DE11111111111111111111', 'RE-2026-00012 vielen Dank', null])
  assert.equal(l[2].verwendungszweck, 'Rueckgabe ohne Felder')
  // Valuta im alten, Buchung im neuen Jahr
  assert.equal(parseMt940(':20:X\n:60F:C261231EUR0,\n:61:2612310102C1,00NTRF\n:62F:C270102EUR1,00\n')[0].buchungsdatum, '2027-01-02')
  assert.equal(feld86('166?20EREF+R1?21SVWZ+Zweck').referenz, 'R1')
})

test('MT940: fehlt ein Umsatz oder ist einer unlesbar, wird nichts eingelesen', () => {
  assert.throws(() => parseMt940(MT.replace('250,50', '250,40')), /ergeben 1\.100,40.*nennt 1\.100,50/)
  assert.throws(() => parseMt940(MT.replace('2612311231C250,50', '261331C250,50')), /Umsatz 1 ist nicht lesbar/)
  assert.throws(() => parseMt940(':20:X\n:60F:C261231EUR0,\n:62F:C270102EUR0,\n'), /keine Umsätze/)
})

const SPARKASSE = [['Sparkasse Muster', 'Kontostand am 30.11.2026, Auszug Nr. 11 1.000,00', 'Datum Erläuterung Betrag Soll EUR Betrag Haben EUR',
  '01.12.2026 Lastschrift -45,10', 'Telekom Beispiel GmbH', 'Rechnung 4711', '02.12.2026 Gutschrift Überweisung 1.250,00', 'Max Mustermann', 'RE-2026-00012', 'Seite 1 von 2'],
['Kontoauszug 12/2026', '30.12.2026 Entgelt -4,90', 'Kontostand am 31.12.2026 um 20:03 Uhr 2.200,00']]
const VOLKSBANK = [['alter Kontostand vom 30.11.2026 1.000,00 H', '01.12. 01.12. Basislastschrift PN:931 45,00 S', 'Versicherung Beispiel', 'Übertrag auf Blatt 2 955,00 H'],
  ['30.11. 02.12. Überweisungsgutschr. 100,00 H', 'Eva Beispiel', 'neuer Kontostand vom 31.12.2026 1.055,00 H']]

test('PDF: zwei Bauarten, Seitenwechsel, Namen und Zweck', () => {
  const s = parsePdfZeilen(SPARKASSE)
  assert.deepEqual(s.map((u) => [u.buchungsdatum, u.betrag, u.gegenpartei]), [['2026-12-01', -45.1, 'Telekom Beispiel GmbH'], ['2026-12-02', 1250, 'Max Mustermann'], ['2026-12-30', -4.9, 'Entgelt']])
  assert.match(s[1].verwendungszweck, /RE-2026-00012/)
  assert.deepEqual(parsePdfZeilen(VOLKSBANK).map((u) => [u.buchungsdatum, u.betrag]), [['2026-12-01', -45], ['2026-11-30', 100]])
  // Auszug über den Jahreswechsel: Dezember gehört ins alte Jahr
  assert.deepEqual(parsePdfZeilen([['Alter Saldo 10,00', '30.12. Kauf -5,00', '02.01. Kauf -1,00', 'Neuer Saldo vom 03.01.2027 4,00']]).map((u) => u.buchungsdatum), ['2026-12-30', '2027-01-02'])
})

test('PDF: geht die Rechnung nicht auf oder fehlt der Kontostand, wird nichts übernommen', () => {
  assert.throws(() => parsePdfZeilen([SPARKASSE[0]]), /kein alter und neuer Kontostand/)
  assert.throws(() => parsePdfZeilen([SPARKASSE[0].filter((z) => !z.startsWith('01.12')), SPARKASSE[1]]), /nicht sicher lesen.*2\.245,10.*2\.200,00/)
  assert.throws(() => parsePdfZeilen([['Alter Saldo 10,00', '30.12.2026 Kauf 5,00', 'Neuer Saldo 5,00']]), /nicht sicher lesen/, 'Betrag ohne Vorzeichen')
  const st = (str, x, y, width = 20) => ({ str, width, transform: [1, 0, 0, 1, x, y] })
  assert.deepEqual(zeilenAusStuecken([st('-45,10', 300, 700), st('01.12.2026', 10, 701), st('Last', 80, 700), st('schrift', 100, 700), st('Telekom', 80, 688)]), ['01.12.2026 Lastschrift -45,10', 'Telekom'])
})

test('ZIP: mehrere Auszüge, überlappende Tage einmal, Excel abgelehnt', async () => {
  const z = new JSZip(); z.file('a/1.sta', MT); z.file('a/2.sta', MT); z.file('3.csv', 'Buchungstag;Betrag;Name;Verwendungszweck\n05.01.2027;10,00;Eva;X\n'); z.file('__MACOSX/1.sta', 'Müll')
  const { format, umsaetze } = await leseKontoauszug(datei(await z.generateAsync({ type: 'uint8array' })))
  assert.equal(umsaetze.length, 4); assert.match(format, /aus ZIP/)
  const x = new JSZip(); x.file('[Content_Types].xml', '<a/>'); await assert.rejects(leseKontoauszug(datei(await x.generateAsync({ type: 'uint8array' }))), /Excel/)
  const l = new JSZip(); l.file('lies.txt', 'x'); await assert.rejects(leseKontoauszug(datei(await l.generateAsync({ type: 'uint8array' }))), /kein Kontoauszug/)
  assert.equal((await leseKontoauszug(datei(MT))).format, 'MT940')
})

test('Gleicher Tag und Betrag aus einer anderen Datei gilt als vermutlich doppelt, so oft wie vorhanden', () => {
  const u = (import_hash, betrag = 10, buchungsdatum = '2026-12-01') => ({ import_hash, betrag, buchungsdatum })
  const t = (a, b) => { const r = doppelteTrennen(a, b); return [r.neu.map((x) => x.import_hash), r.doppelt.map((x) => x.import_hash)] }
  assert.deepEqual(t([u('a'), u('b')], [u('a')]), [['b'], []], 'dieselbe Datei, ein Umsatz mehr')
  assert.deepEqual(t([u('p1'), u('p2')], [u('c1', '10.00')]), [['p2'], ['p1']], 'zwei gleiche, einer war schon da')
  assert.deepEqual(t([u('p1', 11), u('p2', 10, '2026-12-02')], [u('c1')]), [['p1', 'p2'], []])
})
