// Bündelt die Migrationen in wenige Teile zum Kopieren in den Supabase-SQL-Editor.
// Aufruf: node scripts/einspielen-buendeln.mjs [ab-nummer]   → Ordner einspielen/ (nicht im Git)
// Beispiel Update ab 049: node scripts/einspielen-buendeln.mjs 049
import fs from 'node:fs'
import path from 'node:path'
import { SUPABASE_DIR, migrationsDateien } from './pglite-db.mjs'

const ab = process.argv[2] || '000'
const ZIEL = path.join(SUPABASE_DIR, '..', 'einspielen')
const MAX = 60 * 1024

export function buendeln(dateien, lesen, max = MAX) {
  const teile = []
  let akt = null
  for (const f of dateien) {
    const sql = `-- ===== ${f} =====\n${lesen(f).trim()}\n\n`
    if (!akt || (akt.groesse + sql.length > max && akt.dateien.length)) { akt = { dateien: [], sql: '', groesse: 0 }; teile.push(akt) }
    akt.dateien.push(f); akt.sql += sql; akt.groesse += sql.length
  }
  return teile
}

if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const dateien = migrationsDateien().filter((f) => f.slice(0, 3) >= ab)
  const teile = buendeln(dateien, (f) => fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', f), 'utf8'))
  fs.rmSync(ZIEL, { recursive: true, force: true }); fs.mkdirSync(ZIEL)
  teile.forEach((t, i) => {
    const name = `teil-${i + 1}-von-${teile.length}.sql`
    const kopf = `-- Werkstatt-App: Teil ${i + 1} von ${teile.length} (${t.dateien[0]} bis ${t.dateien.at(-1)})\n-- Komplett in den Supabase-SQL-Editor einfügen → Run. Danach den nächsten Teil.\n\n`
    fs.writeFileSync(path.join(ZIEL, name), kopf + t.sql)
    console.log(`${name}: ${t.dateien[0]} … ${t.dateien.at(-1)} (${Math.round(t.groesse / 1024)} KB)`)
  })
}
