// Führt alle Migrationen und alle SQL-Tests (supabase/test*.sql) in einer echten
// PostgreSQL-Instanz (PGlite) mit Supabase-Rollen aus. Jede Testdatei bekommt eine frische Datenbank.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { frischeDatenbank, migrationsDateien, psqlAusfuehren, sqlTestDateien, SUPABASE_DIR } from '../scripts/pglite-db.mjs'

test('Migrationen sind lückenlos nummeriert', () => {
  const nummern = migrationsDateien().map((f) => Number(f.slice(0, 3)))
  nummern.forEach((n, i) => assert.equal(n, i + 1, `Lücke oder Doppelung bei ${n}`))
})

test('Alle Migrationen laufen mit Supabase-Rollen durch', async () => {
  const db = await frischeDatenbank()
  await db.close()
})

test('Migrationen lassen sich ein zweites Mal ausführen', async () => {
  const db = await frischeDatenbank()
  const nichtWiederholbar = new Set(['001_schema.sql', '002_storage.sql'])
  for (const f of migrationsDateien().filter((f) => !nichtWiederholbar.has(f))) {
    await assert.doesNotReject(db.exec(fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', f), 'utf8')), f)
  }
  await db.close()
})

for (const datei of sqlTestDateien()) {
  test(`SQL-Test ${datei}`, async () => {
    const db = await frischeDatenbank()
    try {
      await psqlAusfuehren(db, fs.readFileSync(path.join(SUPABASE_DIR, datei), 'utf8'))
    } finally {
      await db.close()
    }
  })
}

test('psql-Ersatz: \\gset und :\'var\'', async () => {
  const { PGlite } = await import('@electric-sql/pglite')
  const db = new PGlite()
  await psqlAusfuehren(db, `\\set ON_ERROR_STOP 1
create table t (id int, name text);
insert into t values (1, 'O''Brien') returning name as n \\gset
do $$ begin
  if (select count(*) from t) <> 1 then raise exception 'x;'; end if;
end $$;
insert into t select 2, :'n';`)
  const r = await db.query('select name from t where id = 2')
  assert.equal(r.rows[0].name, "O'Brien")
  await db.close()
})

test('054 auf bestehender Installation: vorhandene Konten bleiben freigeschaltet, später angelegte nicht', async () => {
  const datei = migrationsDateien().find((f) => f.startsWith('054_'))
  const vorher = migrationsDateien()[migrationsDateien().indexOf(datei) - 1]
  const db = await frischeDatenbank({ bis: vorher })
  try {
    await db.exec(`insert into auth.users (id, email) values
      ('00000000-0000-0000-0000-00000000000a', 'alt1@example.org'), ('00000000-0000-0000-0000-00000000000b', 'alt2@example.org')`)
    await db.exec(fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', datei), 'utf8'))
    await db.exec(fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', datei), 'utf8'))  // mehrfach ausführbar
    await db.exec(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000c', 'neu@example.org')`)
    const r = await db.query('select email from mitarbeiter_zugang order by email')
    assert.deepEqual(r.rows.map((x) => x.email), ['alt1@example.org', 'alt2@example.org'])
  } finally {
    await db.close()
  }
})

test('Prüfskript supabase/pruefen.sql: alles OK nach allen Migrationen, FEHLT vor 054', async () => {
  const skript = fs.readFileSync(path.join(SUPABASE_DIR, 'pruefen.sql'), 'utf8')
  const ausfuehren = async (db) => {
    await db.exec(skript.slice(0, skript.lastIndexOf('select * from pg_temp')))
    return (await db.query('select * from pg_temp.werkstatt_pruefen() order by nr')).rows
  }
  const voll = await frischeDatenbank()
  try {
    await voll.exec(`insert into auth.users (email) values ('chef@example.org')`)
    const r = await ausfuehren(voll)
    const schlecht = r.filter((x) => x.ergebnis === 'FEHLT')
    assert.deepEqual(schlecht, [], JSON.stringify(schlecht))
    assert.equal(r.length, 12)
  } finally { await voll.close() }
  const alt = await frischeDatenbank({ bis: '053_zzz' })
  try {
    const r = await ausfuehren(alt)
    assert.deepEqual(r.filter((x) => x.ergebnis === 'FEHLT').map((x) => x.nr), [7])
  } finally { await alt.close() }
})
