import test from 'node:test'
import assert from 'node:assert/strict'
import { altteilPauschal, saetzeLesen, steuerZeilen, summen, ustSaetze } from '../src/lib/steuer.js'
import { rechnungsDaten } from '../src/lib/rechnungsdaten.js'
import { xrechnungFehlend, xrechnungXml } from '../src/lib/xrechnung.js'
import { buchungen } from '../src/lib/datev.js'
import { frischeDatenbank, psqlAusfuehren } from '../scripts/pglite-db.mjs'
import fs from 'node:fs'

const P = (o) => ({ pos: 1, bezeichnung: 'X', menge: 1, einheit: 'Stk', einzelpreis_netto: 1000, rabatt_prozent: 0, ust_satz: 19, ...o })

test('Altteilsteuer: UStAE-Beispiel 1.000 € ergibt 1.209 €', () => {
  const s = summen([P({ altteil_netto: 100 })])
  assert.deepEqual([s.netto, s.ust, s.brutto], [1000, 209, 1209])
  assert.deepEqual(steuerZeilen(s.gruppen).map((z) => z.ust), [190, 19])
  assert.equal(altteilPauschal(P({ rabatt_prozent: 10 })), 90)
  assert.equal(summen([P({ altteil_netto: 100 })], { klein: true }).brutto, 1000, 'Kleinunternehmer: keine Altteilsteuer')
})
test('Steuerfälle werden getrennt, normale 0 % bleiben eigene Gruppe', () => {
  const s = summen([P(), P({ ust_satz: 7 }), P({ ust_satz: 0 }), P({ ust_satz: 0, ust_art: 'ig' }), P({ ust_satz: null })], { standard: 19 })
  assert.equal(s.gruppen.length, 4); assert.equal(s.brutto, 5450)
})
test('Steuersätze aus den Einstellungen', () => {
  assert.deepEqual(saetzeLesen('19; 7; 5,5 %; 0'), [19, 7, 5.5, 0])
  assert.throws(() => saetzeLesen('neunzehn')); assert.throws(() => saetzeLesen('190'))
  assert.deepEqual(ustSaetze({ ust_saetze: [7], standard_ust: 16 }), [16, 7, 0])
  assert.deepEqual(ustSaetze(null), [19, 7, 0])
})
const F = { name: 'W', strasse: 'A', plz: '1', ort: 'B', ust_id: 'DE1', telefon: '1', email: 'a@b', iban: 'DE1' }
const K = { nachname: 'K', strasse: 'A', plz: '1', ort: 'B', email: 'k@b', kundennr: 'K1' }
test('E-Rechnung: Altteil wie KoSIT-Testfall 03.06a', () => {
  const d = rechnungsDaten({ typ: 'rechnung', status: 'entwurf', rechnungsnr: 'R1', rechnungsdatum: '2026-01-01', leistungsdatum: '2026-01-01' }, [P({ altteil_netto: 100 }), P({ pos: 2, einzelpreis_netto: 500 })], { firma: F, kunde: K })
  const x = xrechnungXml(d)
  assert.equal(x.match(/<ram:IncludedSupplyChainTradeLineItem>/g).length, 4)
  assert.match(x, /<ram:CalculatedAmount>304\.00<\/ram:CalculatedAmount>[\s\S]*?<ram:BasisAmount>1600\.00</)
  assert.match(x, /<ram:BasisAmount>-100\.00<\/ram:BasisAmount><ram:CategoryCode>Z</)
  assert.match(x, /<ram:GrandTotalAmount>1804\.00</)
  assert.deepEqual(xrechnungFehlend(rechnungsDaten({ typ: 'rechnung' }, [P({ ust_satz: 0, ust_art: 'rc' })], { firma: F, kunde: K })), ['USt-IdNr. des Kunden'])
})
test('DATEV: Altteil über Tauschkonto, Steuerfälle auf eigene Konten, Forderung stimmt', () => {
  const r = { rechnungsnr: 'R1', rechnungsdatum: '2026-01-01', leistungsdatum: '2026-01-01', typ: 'rechnung', kunde_snapshot: { kundennr: 'K1', anzeigename: 'K' },
    ust_aufschluesselung: [{ ust_satz: 19, netto: 1000, ust: 209, altteil: 100 }, { ust_satz: 0, art: 'ig', netto: 50, ust: 0 }, { ust_satz: 0, art: 'diff', netto: 70, ust: 0 }] }
  const ohne = buchungen({ firma: { datev_kontenrahmen: '03' }, rechnungen: [r] })
  assert.equal(ohne.warnungen.length, 2, 'ohne Konto wird gewarnt statt falsch gebucht'); assert.equal(ohne.buchungen.length, 1)
  const mit = buchungen({ firma: { datev_kontenrahmen: '03', datev_konten: { altteil: 8999, erloes5: 8310 } }, rechnungen: [r] })
  assert.deepEqual(mit.buchungen.map((b) => [b.umsatz, b.sh, b.gegenkonto]), [[1309, 'S', 8400], [100, 'H', 8999], [50, 'S', 8125]])
  assert.equal(mit.buchungen.slice(0, 2).reduce((s, b) => s + b.brutto, 0), 1209)
})
test('Update 061: Prüfsummen alter Rechnungen bleiben gültig', async () => {
  const db = await frischeDatenbank({ bis: '060_zzz' })
  await db.exec(`insert into firma (name) values ('Test'); insert into kunde (typ, firmenname) values ('gewerbe', 'K');
    insert into rechnung (kunde_id, leistungsdatum) select id, current_date from kunde;
    insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz) select id, 1, 'A', 1, 100, 19 from rechnung;
    select rechnung_festschreiben(id) from rechnung;`)
  await psqlAusfuehren(db, fs.readFileSync(new URL('../supabase/migrations/061_altteil_steuersaetze.sql', import.meta.url), 'utf8'))
  assert.equal((await db.query('select * from pruefe_hashkette()')).rows.length, 0)
  await db.close()
})
