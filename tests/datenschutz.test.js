import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { DIENSTLEISTER, FRIST_TEXT, KI_DATEN, VERZEICHNIS, auskunftAbschnitte, hinweisAbschnitte, mitarbeiterAbschnitte, monateText, restzeit } from '../src/lib/datenschutz.js'
import { MODI } from '../supabase/functions/lieferschein-lesen/eingabe.js'
import { zugangAuswerten } from '../src/lib/zugang.js'

test('Restzeit: abgelaufen, 72 Stunden, Tage', () => {
  const t = new Date('2026-12-01T10:00:00Z')
  assert.equal(restzeit('2026-12-01T09:59:00Z', t).text, 'Frist abgelaufen')
  assert.deepEqual(restzeit('2026-12-03T10:00:00Z', t), { text: 'noch 48 Std.', ton: 'rot' })
  assert.deepEqual(restzeit('2026-12-09T10:00:00Z', t), { text: 'noch 8 Tage', ton: 'gelb' })
  assert.deepEqual(restzeit(null, t), { text: '–', ton: 'grau' })
})
test('Fristen als Text; jede Frist der Datenbank hat eine Bezeichnung', () => {
  assert.deepEqual([1, 6, 12, 36, null].map(monateText), ['1 Monat', '6 Monate', '1 Jahr', '3 Jahre', 'keine Frist'])
  const sql = fs.readFileSync(new URL('../supabase/migrations/067_datenschutz.sql', import.meta.url), 'utf8')
  const arten = [...sql.slice(sql.indexOf('insert into loeschfrist'), sql.indexOf('on conflict (art)')).matchAll(/\('(\w+)', \d/g)].map((m) => m[1]).concat('schriftverkehr' /* 085 */, 'arbeitszeiten', 'posteingang', 'datenschutz' /* 119 */).sort()
  assert.deepEqual(Object.keys(FRIST_TEXT).sort(), arten)
})
test('Datenschutzhinweis: Pflichtangaben, eigene Fristen, ohne leere Zeilen', () => {
  const t = hinweisAbschnitte({ name: 'Werkstatt X', ort: 'Y', email: 'a@b.de', fristen: { terminanfragen: 3 } }).flat().join('\n')
  for (const w of ['Werkstatt X', 'a@b.de', 'Auskunft', 'Beschwerde', 'Terminanfragen: 3 Monate', '8 Jahre', 'widerrufen']) assert.ok(t.includes(w), w)
  assert.ok(!/undefined|null/.test(t))
  assert.ok(VERZEICHNIS.every((v) => Object.values(v).every(Boolean)))
})
test('Hinweise für Kunden und Mitarbeiter: Pflichtinhalte nach Art. 13, 14 und 21, eigene Fristen stimmen', () => {
  const F = { name: 'W', fristen: { chat: null, arbeitszeiten: 24, kunden: 48 } }, k = hinweisAbschnitte(F), m = mitarbeiterAbschnitte(F)
  for (const a of [k, m]) {
    assert.equal(a.filter((x) => x[2]).length, 1); assert.match(a.find((x) => x[2])[1], /jederzeit Widerspruch einlegen/)   // getrennt von allem anderen, Art. 21 Abs. 4
    const t = a.flat().join('\n')
    for (const w of ['Buchstabe b', 'Buchstabe c', 'Buchstabe f', 'Art. 45', 'Art. 46', 'Kopie', 'Auskunft', 'Berichtigung', 'Löschung', 'Einschränkung', 'Übertragung', 'widerrufen', 'Aufsichtsbehörde']) assert.ok(t.includes(w), w)
    assert.ok(!/undefined|null|keine Frist/.test(t))
  }
  const t = k.flat().join('\n'), u = m.flat().join('\n')
  for (const w of ['Buchstabe a', 'IP-Adresse', 'Online-Speicher', 'Online-Kalender', 'WhatsApp', 'Fahrzeugschein', 'Kundendaten: 4 Jahre']) assert.ok(t.includes(w), w)
  assert.ok(t.includes('Chat und Nachrichten: bis die Daten nicht mehr gebraucht werden'))   // „nie“ darf nicht als 3 Jahre erscheinen
  for (const w of ['Stundenkonto', 'ohne Angabe des Grundes', 'Unterweisungen', '2 Jahre nach Ende des Monats', '12 Monate', 'Standort']) assert.ok(u.includes(w), w)
})
test('Alles, was an den KI-Dienst geht, steht in den Datenschutztexten', () => {
  assert.deepEqual(Object.keys(KI_DATEN).sort(), [...MODI].sort())
  const eintrag = DIENSTLEISTER.find(([n]) => n.startsWith('Anthropic'))[1]
  for (const t of Object.values(KI_DATEN)) assert.ok(eintrag.includes(t), t)
  const hinweis = hinweisAbschnitte({}).flat().join(' ')
  for (const w of ['KI-Dienst', 'Fahrzeugschein', 'Kennzeichen', 'Tacho', 'diktierte']) assert.ok(hinweis.includes(w), w)
})
test('Auskunft: lesbar, leere Bereiche fehlen, Bilder nicht als Zeichensalat', () => {
  const a = auskunftAbschnitte({ stammdaten: { anzeigename: 'Petra', email: null, erinnerung_ok: true }, fahrzeuge: [], auftraege: [{ auftragsnr: 'AU-1', annahme_am: '2026-12-01T09:00:00Z', unterschrift: 'data:image/png;base64,xx', positionen: [{ menge: 1, bezeichnung: 'Öl' }] }] })
  assert.deepEqual(a.map((x) => x[0]), ['Stammdaten', 'Aufträge (1)'])
  assert.equal(a[0][1][0], 'Name: Petra · Erinnerungen erlaubt: ja')
  assert.match(a[1][1][0], /Auftrag: AU-1 .*als Bild gespeichert\n   – 1 × Öl/)
  // Verschachteltes und Unbekanntes fehlt nie still
  const b = auskunftAbschnitte({ rechnungen: [{ rechnungsnr: 'R1', anschrift: { strasse: 'Weg 1', plz: null }, positionen: [{ menge: 2, einheit: 'l', bezeichnung: 'Öl', einzelpreis_netto: 5 }] }], neuer_bereich: [{ x: 'da' }] })
  assert.match(b[1][1][0], /Rechnung: R1 · Anschrift: Straße: Weg 1\n   – 2 l Öl, 5,00.€ netto$/); assert.deepEqual(b[2], ['Neuer bereich (1)', ['X: da']])
})
test('Fernabmeldung wird erkannt, auch vor Zwei-Faktor', () => {
  assert.equal(zugangAuswerten({ data: { freigeschaltet: false, sitzung: 'beendet', zwei_faktor: 'code' } }), 'beendet')
  assert.equal(zugangAuswerten({ data: { freigeschaltet: false, sitzung: 'ok', zwei_faktor: null } }), 'gesperrt')
})
