// Die Demo muss sich an jedem Tag aufbauen lassen. Scheitert der Aufbau, läuft sie ohne Speichern und verliert beim Neuladen alles.
// Rund um den 23.12. liegen zwei Jahresinventuren im Demo-Jahr: Fehlmengen darf die Bestellrechnung nicht übersehen.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'

const demo = path.resolve(import.meta.dirname, '../src/demo'), quelle = fs.readFileSync(path.join(demo, 'pgrest.js'), 'utf8')
const sql = Object.fromEntries([...quelle.matchAll(/^import (\w+) from ['"](.+?\.sql)\?raw['"]/gm)].map((m) => [m[1], fs.readFileSync(path.resolve(demo, m[2]), 'utf8')]))
const seeds = [...quelle.matchAll(/^ {2}await db\.exec\((seed\w+)\)/gm)].map((m) => m[1])
const migrationen = /const MIGRATIONEN = \(\) => \[(.+?)\]/s.exec(quelle)[1].split(',').map((x) => x.trim())
const Echt = Date

for (const tag of (process.env.DEMO_TAGE || '2026-12-23,2027-03-15').split(',')) {
  test(`Demo-Daten lassen sich am ${tag} aufbauen`, async () => {
    const versatz = Echt.parse(tag + 'T12:00:00Z') - Echt.now()
    globalThis.Date = class extends Echt { constructor(...a) { a.length ? super(...a) : super(Echt.now() + versatz) } static now() { return Echt.now() + versatz } }
    try {
      const { erzeugeHistorie, HILFSFUNKTIONEN } = await import(`../src/demo/historie.js?${tag}`)
      const db = await PGlite.create(), migrieren = async () => { for (const m of migrationen) await db.exec(sql[m]) }
      await db.exec(sql.schemaSql); await migrieren()
      assert.equal((await db.query('select current_date::text d')).rows[0].d, tag)
      await erzeugeHistorie(db, () => {}, { hilfsfunktionen: HILFSFUNKTIONEN })
      assert.ok(seeds.length > 8)
      for (const s of seeds) { await assert.doesNotReject(db.exec(sql[s]), s); if (s === 'seedPaket3') await migrieren() }
      const inv = (await db.query('select count(*)::int n, sum(abs(p.ist - p.soll))::int d from inventur i join inventur_position p on p.inventur_id = i.id')).rows[0]
      if (tag === '2026-12-23') assert.ok(inv.d > 0, 'Inventur ohne Differenzen wirkt unecht')
      assert.equal((await db.query('select count(*)::int n from v_lagerbestand where bestand < 0')).rows[0].n, 0)
      await db.close()
    } finally { globalThis.Date = Echt }
  })
}
