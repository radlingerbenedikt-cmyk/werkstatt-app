// Anzeige, Datenbank, PDF und E-Rechnung müssen auf denselben Cent kommen
import test from 'node:test'
import assert from 'node:assert/strict'
import { positionNetto, round2, summen } from '../src/lib/steuer.js'
import { rechnungsDaten } from '../src/lib/rechnungsdaten.js'
import { xrechnungXml } from '../src/lib/xrechnung.js'
import { berechne } from '../src/lib/mahnung.js'
import { frischeDatenbank } from '../scripts/pglite-db.mjs'

let keim = 20261223
const z = (a, b) => { keim = (keim * 1103515245 + 12345) % 2147483648; return a + Math.floor((keim / 2147483648) * (b - a + 1)) }
const div = (n, d) => { const m = n < 0n; if (m) n = -n; const r = (n * 2n + d) / (2n * d); return m ? -r : r }
const posZufall = () => ({ menge: (z(1, 3) === 1 ? z(1, 9999) : z(1, 20) * 1000) / 1000, einzelpreis_netto: (z(0, 1) ? z(1, 500000) * 100 : z(1, 9999999)) / 10000, rabatt_prozent: (z(1, 3) === 1 ? z(1, 9999) : z(0, 30) * 100) / 100 })

test('Runden stimmt mit exakter Rechnung überein', () => {
  assert.equal(round2(1479.09 * 5 * 0.1), 739.55); assert.equal(round2(-1.005), -1.01); assert.equal(round2(16528.5 * 7 / 100), 1157); assert.equal(round2(0), 0)
  assert.equal(positionNetto({ menge: -5, einzelpreis_netto: 1479.09, rabatt_prozent: 90 }), -739.55); assert.ok(Number.isNaN(positionNetto({ menge: 'x', einzelpreis_netto: 1 })))
  for (let i = 0; i < 100000; i++) {
    const m = z(1, 20000), p = z(1, 9999999), r = z(0, 9999)
    const soll = Number(div(BigInt(m) * BigInt(p) * BigInt(10000 - r), 1000000000n)) / 100
    assert.equal(positionNetto({ menge: m / 1000, einzelpreis_netto: p / 10000, rabatt_prozent: r / 100 }), soll, `${m / 1000} × ${p / 10000} − ${r / 100} %`)
  }
})

test('Entwurf, festgeschriebene Rechnung und E-Rechnung: derselbe Betrag', async () => {
  const db = await frischeDatenbank(), K = '00000000-0000-0000-0cec-000000000001'
  await db.exec(`insert into firma (id, name, strasse, plz, ort, steuernummer, ust_id, telefon, email, iban) values (1, 'Test', 'S 1', '83022', 'O', '1', 'DE136695976', '08031 1', 'a@example.org', 'DE02120300000000202051') on conflict (id) do nothing;
    insert into kunde (id, nachname, strasse, plz, ort, email) values ('${K}', 'Cent', 'S 2', '83022', 'O', 'k@example.org')`)
  const [firma] = (await db.query('select * from firma')).rows, [kunde] = (await db.query('select * from kunde')).rows
  for (let i = 0; i < 60; i++) {
    const id = `00000000-0000-0000-0cec-${String(1000 + i).padStart(12, '0')}`
    await db.query('insert into rechnung (id, kunde_id, leistungsdatum) values ($1, $2, current_date)', [id, K])
    // Jede fünfte Rechnung enthält eine Position, bei der die alte Rundung danebenlag
    const roh = Array.from({ length: z(1, 8) }, posZufall).concat(i % 5 ? [] : [{ menge: 5, einzelpreis_netto: 1479.09, rabatt_prozent: 90 }])
    const pos = roh.map((p, n) => { const satz = [19, 19, 7, 0][z(0, 3)]; return { ...p, pos: n + 1, bezeichnung: `P${n}`, einheit: 'Stk', ust_satz: satz, altteil_netto: satz && z(0, 4) === 0 ? z(1, 9999) / 100 : null } })
    for (const p of pos) await db.query('insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, rabatt_prozent, ust_satz, altteil_netto) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)', [id, p.pos, p.bezeichnung, p.menge, p.einheit, p.einzelpreis_netto, p.rabatt_prozent, p.ust_satz, p.altteil_netto])
    const vorher = summen(pos), entwurf = rechnungsDaten({ status: 'entwurf' }, pos, { firma, kunde })
    const [r] = (await db.query('select to_jsonb(x) j from rechnung_festschreiben($1) x', [id])).rows.map((x) => x.j)
    const fertig = (await db.query('select to_jsonb(p) j from rechnungsposition p where rechnung_id = $1 order by pos', [id])).rows.map((x) => x.j)
    const db3 = [Number(r.summe_netto), Number(r.summe_ust), Number(r.summe_brutto)]
    assert.deepEqual([vorher.netto, vorher.ust, vorher.brutto], db3, `Anzeige: ${JSON.stringify(roh)}`)
    assert.deepEqual([entwurf.netto, entwurf.ust, entwurf.brutto], db3)
    const xml = xrechnungXml(rechnungsDaten(r, fertig)), zahl = (s) => Math.round(Number(s) * 100)
    const alle = (re, t = xml) => [...t.matchAll(re)].map((m) => m[1])
    assert.equal(zahl(alle(/<ram:GrandTotalAmount>([^<]+)/g)[0]), zahl(db3[2]))
    assert.equal(alle(/<ram:LineTotalAmount>([^<]+)</g).slice(0, -1).reduce((s, x) => s + zahl(x), 0), zahl(db3[0]))
    assert.equal(alle(/<ram:CalculatedAmount>([^<]+)</g).reduce((s, x) => s + zahl(x), 0), zahl(db3[1]))
    for (const t of xml.split('<ram:IncludedSupplyChainTradeLineItem>').slice(1)) {
      const brutto = alle(/GrossPriceProductTradePrice><ram:ChargeAmount>([^<]+)/g, t)[0], nachlass = alle(/<ram:ActualAmount>([^<]+)/g, t)[0], netto = alle(/<ram:NetPriceProductTradePrice><ram:ChargeAmount>([^<]+)/g, t)[0]
      const menge = alle(/<ram:BilledQuantity[^>]*>([^<]+)/g, t)[0], zeile = alle(/<ram:LineTotalAmount>([^<]+)/g, t)[0]
      assert.ok(Math.abs(menge * netto - zeile) < 0.0051, `Zeile ${menge} × ${netto} = ${zeile}`)
      if (brutto) assert.ok(Math.abs(brutto - nachlass - netto) < 1e-9, `${brutto} − ${nachlass} = ${netto}`)
    }
  }
  await db.close()
})

test('Mahnung zählt Kalendertage, auch über die Sommerzeit', () => {
  const v = { kunde_typ: 'privat', verzug_seit: '2027-03-01', offen: 10000 }, f = { basiszinssatz: 1.27, mahn_frist_tage: 10 }
  const c = berechne(v, f, 2, [], '2027-04-30')
  assert.equal(c.verzugTage, 60); assert.equal(c.zinsen, round2(10000 * 6.27 * 60 / 36500)); assert.equal(c.frist_bis, '2027-05-10')
  assert.equal(berechne({ ...v, verzug_seit: '2027-10-01' }, f, 2, [], '2027-11-01').verzugTage, 31)
  assert.equal(berechne(v, f, 2, [], '2027-02-01').verzugTage, 0)
})
