// Erzeugt typische XRechnungen über den echten Weg: Datenbank (Festschreiben,
// Snapshots, Storno) → rechnungsDaten → xrechnungXml. Die Dateien prüft die CI mit dem
// offiziellen KoSIT-Validator. Aufruf: node scripts/xrechnung-beispiele.mjs <zielordner>
import fs from 'node:fs'
import path from 'node:path'
import { frischeDatenbank } from './pglite-db.mjs'
import { rechnungsDaten } from '../src/lib/rechnungsdaten.js'
import { xrechnungXml } from '../src/lib/xrechnung.js'

const FIRMA = `insert into firma (name, inhaber, strasse, plz, ort, steuernummer, ust_id, iban, telefon, email, stundensatz_netto)
  values ('Kfz-Service Muster', 'Max Muster', 'Musterstraße 12', '83209', 'Prien am Chiemsee', '156/123/45678',
          'DE123456789', 'DE89 3704 0044 0532 0130 00', '08051 000000', 'info@kfz-muster.example', 85)`

async function eins(db, sql, params) {
  const r = await db.query(sql, params)
  return r.rows[0]
}

async function rechnungAnlegen(db, { kunde, positionen, leistungsdatum = '2026-11-20', bis = null }) {
  const r = await eins(db, `insert into rechnung (kunde_id, leistungsdatum, leistungszeitraum_bis) values ($1, $2, $3) returning id`,
    [kunde, leistungsdatum, bis])
  let pos = 1
  for (const p of positionen) {
    await db.query(`insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz, rabatt_prozent, altteil_netto, ust_art)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`, [r.id, pos++, p.text, p.menge, p.einheit || 'Stk', p.preis, p.ust ?? 19, p.rabatt ?? 0, p.altteil ?? null, p.art ?? null])
  }
  await db.query('select rechnung_festschreiben($1)', [r.id])
  return r.id
}

async function xml(db, id) {
  const r = await eins(db, 'select * from rechnung where id = $1', [id])
  const pos = (await db.query('select * from rechnungsposition where rechnung_id = $1 order by pos', [id])).rows
  const original = r.storno_von_id ? await eins(db, 'select id, rechnungsnr, rechnungsdatum from rechnung where id = $1', [r.storno_von_id]) : null
  return xrechnungXml(rechnungsDaten(r, pos, { original }))
}

export async function beispiele() {
  const db = await frischeDatenbank()
  await db.exec(FIRMA)
  const privat = (await eins(db, `insert into kunde (typ, vorname, nachname, strasse, plz, ort, email)
    values ('privat', 'Anna', 'Beispiel', 'Seestraße 3', '83209', 'Prien am Chiemsee', 'anna@example.org') returning id`)).id
  const gewerbe = (await eins(db, `insert into kunde (typ, firmenname, strasse, plz, ort, email, ust_id)
    values ('gewerbe', 'Bäckerei Musterhof & Söhne GmbH', 'Dorfplatz 3', '83104', 'Tuntenhausen', 'buchhaltung@musterhof.example', 'DE987654321') returning id`)).id
  const behoerde = (await eins(db, `insert into kunde (typ, firmenname, strasse, plz, ort, email, leitweg_id)
    values ('gewerbe', 'Gemeinde Musterdorf', 'Rathausplatz 1', '83093', 'Bad Endorf', 'rechnung@musterdorf.example', '991-12345-67') returning id`)).id

  const faelle = {}
  faelle['01-privat-oelwechsel'] = await rechnungAnlegen(db, { kunde: privat, positionen: [
    { text: 'Motoröl 5W-30 LL-04', menge: 5.5, einheit: 'L', preis: 14.9 },
    { text: 'Ölfilter', menge: 1, preis: 12.5 },
    { text: 'Arbeitszeit Ölwechsel', menge: 0.5, einheit: 'Std', preis: 85 }] })
  faelle['02-gewerbe-rabatt-zwei-steuersaetze'] = await rechnungAnlegen(db, { kunde: gewerbe, positionen: [
    { text: 'Bremsscheiben VA (Paar)', menge: 1, einheit: 'Paar', preis: 124.8, rabatt: 10 },
    { text: 'Bremsbeläge VA', menge: 1, einheit: 'Satz', preis: 64.9, rabatt: 10 },
    { text: 'Fachbuch Fahrzeugpflege', menge: 1, preis: 19.9, ust: 7 },
    { text: 'Arbeitszeit', menge: 1.8, einheit: 'Std', preis: 85 }] })
  faelle['03-sammelrechnung-leistungszeitraum'] = await rechnungAnlegen(db, { kunde: gewerbe, leistungsdatum: '2026-11-01', bis: '2026-11-30',
    positionen: [{ text: 'Reifen 225/45 R17', menge: 4, preis: 89 }, { text: 'Reifenmontage pauschal', menge: 1, einheit: 'pausch.', preis: 60 }] })
  faelle['04-behoerde-leitweg-id'] = await rechnungAnlegen(db, { kunde: behoerde, positionen: [
    { text: 'HU-Vorbereitung Kommunalfahrzeug', menge: 2, einheit: 'Std', preis: 85 }] })
  const stornoOriginal = await rechnungAnlegen(db, { kunde: privat, positionen: [{ text: 'Batterie 70 Ah', menge: 1, preis: 139 }] })
  faelle['05-storno-gutschrift'] = (await eins(db, `select id from rechnung_stornieren($1, 'Falscher Artikel')`, [stornoOriginal])).id

  const altteil = [{ text: 'Austauschmotor', menge: 1, preis: 1000, altteil: 100 }, { text: 'Montage', menge: 1, einheit: 'Std', preis: 500 }]
  faelle['07-altteilsteuer'] = await rechnungAnlegen(db, { kunde: privat, positionen: altteil })
  const altteilOriginal = await rechnungAnlegen(db, { kunde: privat, positionen: altteil })
  faelle['08-altteilsteuer-storno'] = (await eins(db, `select id from rechnung_stornieren($1, 'Falscher Motor')`, [altteilOriginal])).id
  faelle['09-altteil-und-durchlaufender-posten'] = await rechnungAnlegen(db, { kunde: privat, positionen: [
    { text: 'Austausch-Lichtmaschine', menge: 1, preis: 220, altteil: 22 }, { text: 'Prüfgebühr HU (verauslagt)', menge: 1, preis: 95, ust: 0, art: 'durchlaufend' }, { text: 'Null-Satz', menge: 1, preis: 10, ust: 0 }] })
  const eu = (await eins(db, `insert into kunde (typ, firmenname, strasse, plz, ort, land, email, ust_id)
    values ('gewerbe', 'Autohaus Beispiel GmbH', 'Hauptstraße 1', '6330', 'Kufstein', 'AT', 'buchhaltung@autohaus.example', 'ATU12345678') returning id`)).id
  faelle['10-eu-lieferung'] = await rechnungAnlegen(db, { kunde: eu, positionen: [{ text: 'Getriebe', menge: 1, preis: 800, ust: 0, art: 'ig' }] })
  faelle['11-reverse-charge'] = await rechnungAnlegen(db, { kunde: eu, positionen: [{ text: 'Reparatur Firmenwagen', menge: 3, einheit: 'Std', preis: 95, ust: 0, art: 'rc' }] })
  faelle['12-ausfuhr'] = await rechnungAnlegen(db, { kunde: gewerbe, positionen: [{ text: 'Motorhaube', menge: 1, preis: 300, ust: 0, art: 'ausfuhr' }] })
  faelle['13-differenzbesteuert'] = await rechnungAnlegen(db, { kunde: privat, positionen: [{ text: 'Gebrauchter Anhänger', menge: 1, preis: 900, ust: 0, art: 'diff' }] })

  await db.query('update firma set kleinunternehmer = true, ust_id = null')
  faelle['06-kleinunternehmer'] = await rechnungAnlegen(db, { kunde: privat, positionen: [
    { text: 'Scheibenwischer wechseln', menge: 1, preis: 35 }] })

  const out = {}
  for (const [name, id] of Object.entries(faelle)) out[name] = await xml(db, id)
  await db.close()
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ziel = process.argv[2] || 'xrechnung-beispiele'
  fs.mkdirSync(ziel, { recursive: true })
  for (const [name, inhalt] of Object.entries(await beispiele())) {
    fs.writeFileSync(path.join(ziel, `${name}.xml`), inhalt)
    console.log('geschrieben', path.join(ziel, `${name}.xml`))
  }
}
