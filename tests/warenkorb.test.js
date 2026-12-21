import test from 'node:test'
import assert from 'node:assert/strict'
import { warenkorbAusBeleg, warenkorbLesen, warenkorbPositionen } from '../src/lib/warenkorb.js'

const pos = (q) => { const t = warenkorbLesen(q); return warenkorbPositionen(t, t.sp) }

test('kopierte Tabelle mit deutschen Zahlen, Summenzeile fällt weg', () => {
  const p = pos('Artikel-Nr.\tHersteller\tBezeichnung\tMenge\tEK netto (€)\tGesamt\nGH 1\tMuster\tBremsscheibe 12"; vorn\t2 Stk\t1.234,50 €\t2.469,00 €\nSumme\t\t\t\t\t2.469,00 €')
  assert.equal(p.length, 1)
  assert.deepEqual([p[0].bestellnr, p[0].bezeichnung, p[0].menge, p[0].ek_netto, p[0].fehler, p[0].warnung], ['GH 1', 'Bremsscheibe 12"; vorn', 2, 1234.5, null, null])
})
test('CSV als Datei, Stückpreis aus Gesamtpreis', () => {
  const p = pos(new TextEncoder().encode('Bestellnummer;Bezeichnung;Anzahl;Gesamtpreis\n4711;Filter;4;10,00\n'))
  assert.equal(p[0].ek_netto, 2.5)
})
test('Preis je 100 Stück oder falsche Spalte fällt auf', () => {
  assert.match(pos('Artikelnr;Bezeichnung;Menge;Preis;Gesamt\n1;Schraube;10;25,00;2,50')[0].warnung, /Gesamtsumme/)
})
test('Listenpreis und UVP werden nie als Einkaufspreis genommen', () => {
  const p = pos('Artikelnr;Bezeichnung;Menge;UVP\n1;Filter;1;99,00')
  assert.equal(p[0].fehler, 'Preis fehlt')
})
test('ohne Überschriften bleibt die erste Zeile erhalten', () => {
  const t = warenkorbLesen('4711\tFilter\t2\t9,90\n4712\tÖl\t1\t30,00')
  assert.equal(t.zeilen.length, 2)
  const p = warenkorbPositionen(t, { bestellnr: 0, bezeichnung: 1, menge: 2, ek_netto: 3 })
  assert.deepEqual(p.map((x) => x.ek_netto), [9.9, 30])
})
test('fehlende Menge wird gemeldet, nicht geraten', () => assert.equal(pos('Artikelnr;Bezeichnung;Menge;Preis\n1;Filter;;5')[0].fehler, 'Menge fehlt'))
test('WM: WM-Nr. ist die Bestellnummer, Art-Nr. die des Herstellers', () => {
  const p = pos('Art-Nr.;WM-Nr.;Bezeichnung;Menge;Preis\nABC408;181.29.37;Lampe;1;12,50')[0]
  assert.deepEqual([p.bestellnr, p.herstellernr], ['181.29.37', 'ABC408'])
  assert.equal(pos('Art-Nr.;Bezeichnung;Menge;Preis\nX1;Lampe;1;5')[0].bestellnr, 'X1')
})
test('ausgelesenes Bild: Dezimalstellen stimmen, unbekannter Preis bleibt offen', () => {
  const t = warenkorbAusBeleg({ positionen: [{ artikelnr: 'A', bezeichnung: 'Öl', menge: 1.5, ek_netto: 1234.567 }, { bezeichnung: 'Filter', menge: 1, ek_netto: null }, null] })
  const p = warenkorbPositionen(t, t.sp)
  assert.deepEqual([p.length, p[0].menge, p[0].ek_netto, p[1].fehler], [2, 1.5, 1234.567, 'Preis fehlt'])
  assert.throws(() => warenkorbAusBeleg({ positionen: [] }), /Keine Teile/)
})
