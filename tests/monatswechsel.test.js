// Jede Rechnung zählt genau einmal und im richtigen Monat: Datenbank-Auswertungen, Zeiträume der App und das Datum am Gerät
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { frischeDatenbank } from '../scripts/pglite-db.mjs'
import { datumPlusMonate, monatPlus, monatsende } from '../src/lib/monat.js'

test('Monatsende, Vormonat und Monate dazu, auch über Jahr und Schaltjahr', () => {
  assert.deepEqual(['2026-12', '2026-02', '2028-02', '2027-04', '2100-02'].map(monatsende), ['2026-12-31', '2026-02-28', '2028-02-29', '2027-04-30', '2100-02-28'])
  assert.deepEqual([['2027-01', -1], ['2026-12', 1], ['2026-03', -15], ['2026-06', 0]].map((x) => monatPlus(...x)), ['2026-12', '2027-01', '2024-12', '2026-06'])
  assert.deepEqual([['2028-02-29', 24], ['2026-12-31', 2], ['2026-10-25', 24], ['2026-01-31', 1]].map((x) => datumPlusMonate(...x)), ['2030-02-28', '2027-02-28', '2028-10-25', '2026-02-28'])
})

test('Monatsgrenzen hängen nicht an der Uhrzone des Geräts', () => {
  const zeile = `import('./src/lib/monat.js').then((m) => console.log(m.monatsende('2026-12'), m.monatsende('2027-03'), m.datumPlusMonate('2026-12-31', 24)))`
  for (const TZ of ['Europe/Berlin', 'Europe/Athens', 'Asia/Dubai', 'America/New_York', 'Pacific/Auckland']) {
    assert.equal(execFileSync(process.execPath, ['-e', zeile], { env: { ...process.env, TZ }, encoding: 'utf8' }).trim(), '2026-12-31 2027-03-31 2028-12-31', TZ)
  }
})

test('Keine Seite rechnet Monatsgrenzen über Mitternacht am Gerät aus', () => {
  const dateien = fs.readdirSync('src', { recursive: true }).filter((f) => /\.jsx?$/.test(f) && !f.startsWith('demo'))
  for (const f of dateien) assert.doesNotMatch(fs.readFileSync(path.join('src', f), 'utf8'), /isoDatum\(new Date\([a-z]+, ?[a-z]+(?: ?[-+] ?1)?, ?[01]\)\)/, f)
})

test('Datenbank: Rechnungen genau auf den Grenzen, überall dieselbe Monatssumme', async () => {
  const db = await frischeDatenbank()
  try {
    // Jeder Betrag ist eine andere Zweierpotenz: Aus der Summe lässt sich ablesen, welche Rechnung fehlt oder doppelt zählt
    const tage = ['2026-10-31', '2026-11-01', '2026-11-30', '2026-12-01', '2026-12-31', '2027-01-01', '2027-02-28', '2027-03-01', '2027-03-28', '2027-03-31', '2027-12-31', '2028-01-01', '2028-02-29', '2028-03-01']
    await db.exec(`set session_replication_role = replica; insert into kunde (id, nachname) values ('00000000-0000-0000-0000-0000000000aa', 'Grenze')`)
    const id = (n) => `00000000-0000-0000-0000-${String(n + 1).padStart(12, '0')}`
    const rein = async (n, tag, betrag, stornoVon) => {
      await db.query(`insert into rechnung (id, kunde_id, typ, status, rechnungsnr, storno_von_id, rechnungsdatum, leistungsdatum, summe_netto, summe_ust, summe_brutto, kette_nr, festgeschrieben_am)
        values ($1, '00000000-0000-0000-0000-0000000000aa', $2, 'festgeschrieben', $3, $4, $5, $5, $6, 0, $6, $7, $5::date)`, [id(n), stornoVon == null ? 'rechnung' : 'storno', `T-${n}`, stornoVon == null ? null : id(stornoVon), tag, betrag, n + 1])
      await db.query(`insert into rechnungsposition (rechnung_id, pos, bezeichnung, menge, einzelpreis_netto, ust_satz, ek_netto) values ($1, 1, 'Test', $2, $3, 0, 0)`, [id(n), Math.sign(betrag), Math.abs(betrag)])
    }
    for (const [n, tag] of tage.entries()) await rein(n, tag, 2 ** n)
    // Rechnung vom 31.12. wird im neuen Jahr storniert: Der Dezember bleibt, der Januar trägt das Minus
    await rein(tage.length, '2027-01-02', -(2 ** 4), 4)
    await db.exec('set session_replication_role = origin')
    const alle = [...tage.map((t, n) => [t, 2 ** n]), ['2027-01-02', -16]]
    const soll = (von, bis) => alle.reduce((s, [t, b]) => s + (t >= von && t <= bis ? b : 0), 0)

    for (const zone of ['Europe/Berlin', 'UTC', 'America/New_York']) {
      await db.exec(`set timezone = '${zone}'`)
      const sicht = new Map((await db.query('select monat::text as m, umsatz_netto::float8 as u from v_umsatz_monat')).rows.map((r) => [r.m.slice(0, 7), r.u]))
      for (const jahr of [2026, 2027, 2028]) {
        const monate = (await db.query('select cockpit_monate($1) as d', [jahr])).rows[0].d
        assert.equal(monate.length, 12)
        for (let m = 1; m <= 12; m++) {
          const monat = `${jahr}-${String(m).padStart(2, '0')}`, erwartet = soll(`${monat}-01`, monatsende(monat)), wo = `${monat} ${zone}`
          assert.equal(sicht.get(monat) || 0, erwartet, `Übersicht ${wo}`)
          assert.equal(Number(monate[m - 1].umsatz), erwartet, `Monatsvergleich ${wo}`)
          assert.equal(Number((await db.query('select bi_umsatz_monat($1, $2) as d', [jahr, m])).rows[0].d.umsatz), erwartet, `Umsatzanalyse ${wo}`)
          const zeitraum = await db.query('select coalesce(sum(summe_netto), 0)::float8 as u from rechnung where rechnungsdatum >= $1::date and rechnungsdatum <= $2::date', [`${monat}-01`, monatsende(monat)])
          assert.equal(zeitraum.rows[0].u, erwartet, `Steuerberater-Export ${wo}`)
        }
      }
      assert.equal([...sicht.values()].reduce((a, b) => a + b, 0), soll('2000-01-01', '2100-01-01'), 'alles zusammen')
    }
    // Rechnungsdatum und Rechnungsnummer entstehen in deutscher Zeit, auch wenn der Server in UTC läuft
    const { rows } = await db.query(`select proname, array_to_string(proconfig, ',') as c from pg_proc where proname in ('rechnung_festschreiben', 'nummer_intern')`)
    assert.equal(rows.length, 2)
    for (const r of rows) assert.match(r.c, /TimeZone=Europe\/Berlin/i, r.proname)
  } finally { await db.close() }
})
