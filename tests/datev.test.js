import test from 'node:test'
import assert from 'node:assert/strict'
import { ansi, betrag, buchungen, buchungsstapelCsv, debitorenCsv, eingangsGruppen, pruefeDatei } from '../src/lib/datev.js'

const firma = { datev_beraternummer: 1234, datev_mandantennummer: 5, datev_kontenrahmen: '03', name: 'T' }
const re = (nr, gruppen, mehr = {}) => ({ rechnungsnr: nr, typ: 'rechnung', rechnungsdatum: '2026-11-05', leistungsdatum: '2026-11-04', kunde_snapshot: { kundennr: 'K-00012', anzeigename: 'Müller; "Auto"' }, ust_aufschluesselung: gruppen,
  summe_brutto: Math.round(gruppen.reduce((s, g) => s + g.netto + g.ust, 0) * 100) / 100, ...mehr })

test('Ausgangsrechnungen: Summe der Buchungen = Summe der Rechnungen, Storno gegenläufig', () => {
  const l = [re('RE-1', [{ ust_satz: 19, netto: 100.1, ust: 19.02 }, { ust_satz: 7, netto: 0.7, ust: 0.05 }]), re('RE-2', [{ ust_satz: 19, netto: -100.1, ust: -19.02 }], { typ: 'storno' })]
  const { buchungen: b, warnungen } = buchungen({ firma, rechnungen: l })
  assert.deepEqual(b.map((x) => [x.umsatz, x.sh, x.konto, x.gegenkonto]), [[119.12, 'S', 10012, 8400], [0.75, 'S', 10012, 8300], [119.12, 'H', 10012, 8400]])
  assert.deepEqual(warnungen, [])
  const csv = buchungsstapelCsv({ firma, von: '2026-11-01', bis: '2026-11-30', buchungen: b })
  assert.equal(pruefeDatei(csv).datensaetze, 3)
  assert.match(csv, /^119,12;"S";"EUR";;;;10012;8400;"";0511;"RE-1"/m)
  assert.throws(() => buchungsstapelCsv({ firma, von: '2026-12-01', bis: '2026-12-31', buchungen: b }), /außerhalb/)
})
test('Passt die Aufteilung nicht zur Rechnungssumme, wird gewarnt statt falsch gebucht', () => {
  const { buchungen: b, warnungen } = buchungen({ firma, rechnungen: [re('RE-3', [{ ust_satz: 19, netto: 100, ust: 19 }], { summe_brutto: 238 }), re('RE-4', [], { summe_brutto: 50, ust_aufschluesselung: null })] })
  assert.equal(b.length, 0); assert.equal(warnungen.length, 2)
})
test('Lieferantenrechnung: Beleg ist maßgeblich, Cents ausgeglichen, größere Abweichung gemeldet', () => {
  const w = (b) => ({ lieferant: 'L', rechnung_lieferant_nr: '1', beleg_brutto: b }), p = [{ menge: 3, ek_netto: 33.333, satz: 19 }, { menge: 1, ek_netto: 10, satz: 7 }]
  assert.deepEqual(eingangsGruppen(w(null), p).gruppen, [{ satz: 19, brutto: 119 }, { satz: 7, brutto: 10.7 }])
  assert.deepEqual(eingangsGruppen(w(129.68), p), { gruppen: [{ satz: 19, brutto: 118.98 }, { satz: 7, brutto: 10.7 }], warnung: null })
  assert.deepEqual(eingangsGruppen(w(137.5), p).gruppen, []); assert.match(eingangsGruppen(w(137.5), p).warnung, /ergeben 129,70 €, auf dem Beleg stehen 137,50 €/)
  assert.deepEqual(eingangsGruppen(w(125), [p[0]]).gruppen, [{ satz: 19, brutto: 125 }])
  assert.match(eingangsGruppen(w(5), []).warnung, /keine Positionen/)
  const e = { ...w(119), datum: '2026-11-05', gruppen: [{ satz: 19, brutto: 119 }], warnung: null }
  assert.equal(buchungen({ firma, eingang: [e] }).buchungen[0].gegenkonto, 3400)
  assert.equal(buchungen({ firma: { ...firma, kleinunternehmer: true }, eingang: [e] }).buchungen[0].gegenkonto, 3200)
})
test('Umlaute vom Mac, Euro-Zeichen und Trennzeichen im Namen', () => {
  assert.deepEqual([...ansi('Mu\u0308ller €')], [...ansi('Müller €')]); assert.equal(ansi('ü')[0], 0xfc)
  const d = debitorenCsv({ firma, von: '2026-11-01', bis: '2026-11-30', kunden: [{ kundennr: 'K-1', firmenname: 'A;B "C"\nD', anzeigename: 'A;B' }] })
  assert.equal(pruefeDatei(d).datensaetze, 1); assert.equal(betrag(-1.5), '1,50')
})
