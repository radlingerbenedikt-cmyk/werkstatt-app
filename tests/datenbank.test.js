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

test('055 noch einmal ausgeführt gibt keine entzogenen Rechte zurück', async () => {
  const { rechteStand } = await import('../scripts/rechte-erzeugen.mjs')
  const db = await frischeDatenbank()
  try {
    const vorher = await rechteStand(db)
    await db.exec(fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', '055_rechte_ausdruecklich.sql'), 'utf8'))
    assert.deepEqual(await rechteStand(db), vorher)
  } finally { await db.close() }
})

// Jeder SQL-Test läuft für neue Supabase-Projekte (keine automatischen Rechte) und für ältere (alles automatisch)
for (const rechte of ['neu', 'alt']) {
  for (const datei of sqlTestDateien()) {
    test(`SQL-Test ${datei} (Projekt ${rechte})`, async () => {
      const db = await frischeDatenbank({ rechte })
      try {
        await psqlAusfuehren(db, fs.readFileSync(path.join(SUPABASE_DIR, datei), 'utf8'))
      } finally {
        await db.close()
      }
    })
  }
}

test('Rechte: alte und neue Supabase-Projekte sind nach allen Migrationen identisch', async () => {
  const { rechteStand } = await import('../scripts/rechte-erzeugen.mjs')
  const SONDE = `
    create table public.zz_sonde (id serial primary key, x text);
    create function public.zz_sonde_f() returns int language sql as 'select 1';
    create view public.zz_sonde_v as select 1 as eins;`
  const stand = {}
  for (const rechte of ['alt', 'neu']) {
    const db = await frischeDatenbank({ rechte })
    try {
      await db.exec(SONDE)   // spätere Migration ohne eigene GRANTs
      stand[rechte] = (await rechteStand(db)).map((z) => `${z.art} ${z.name} ${z.rolle} ${z.priv}`)
    } finally { await db.close() }
  }
  const nurAlt = stand.alt.filter((z) => !stand.neu.includes(z))
  const nurNeu = stand.neu.filter((z) => !stand.alt.includes(z))
  assert.deepEqual({ nurAlt, nurNeu }, { nurAlt: [], nurNeu: [] })
  // Grundregeln, die für beide gelten
  assert.ok(stand.neu.includes('tabelle public.firma authenticated SELECT'), 'App kann Firmendaten lesen')
  assert.ok(stand.neu.includes('tabelle public.zz_sonde authenticated INSERT'), 'neue Tabellen sind für die App nutzbar')
  assert.ok(stand.neu.includes('funktion public.zz_sonde_f() authenticated EXECUTE'), 'neue Funktionen sind für die App nutzbar')
  assert.ok(!stand.neu.some((z) => / anon (SELECT|INSERT|UPDATE|DELETE)$/.test(z) && z.startsWith('tabelle')), 'anon ohne Tabellenrechte')
  assert.ok(!stand.neu.some((z) => z.includes('public.zz_sonde_f() anon')), 'neue Funktionen nicht für anon')
  assert.ok(!stand.neu.some((z) => / (anon|authenticated) (TRUNCATE|TRIGGER|REFERENCES)$/.test(z)), 'kein TRUNCATE/TRIGGER/REFERENCES über die API')
  assert.ok(!stand.neu.includes('tabelle public.rechnung_versand authenticated UPDATE'), 'GoBD-Sperre bleibt')
})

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
    await db.exec(fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', datei), 'utf8'))  // erneut: wartendes Konto bleibt gesperrt
    const r = await db.query('select email from mitarbeiter_zugang order by email')
    assert.deepEqual(r.rows.map((x) => x.email), ['alt1@example.org', 'alt2@example.org'])
    const m065 = fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', '065_schutzebenen.sql'), 'utf8')
    await db.exec(m065)
    await db.exec(m065)
    assert.deepEqual((await db.query('select distinct rolle from mitarbeiter_zugang')).rows, [{ rolle: 'chef' }], 'vorhandene Konten behalten Chef-Rechte')
  } finally {
    await db.close()
  }
})

test('Prüfskript supabase/pruefen.sql: alles OK nach allen Migrationen, FEHLT vor 054/055', async () => {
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
    assert.equal(r.length, 65)
  } finally { await voll.close() }
  const alt = await frischeDatenbank({ bis: '053_zzz' })
  try {
    const r = await ausfuehren(alt)
    assert.deepEqual(r.filter((x) => x.ergebnis === 'FEHLT').map((x) => x.nr), [7, 11, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65])
  } finally { await alt.close() }
})

test('077 holt Tickets schon anonymisierter Kunden nach, ohne den Protokollschutz offen zu lassen', async () => {
  const db = await frischeDatenbank()
  try {
    await db.exec(`insert into kunde (id, typ, nachname) values ('00000000-0000-0000-0077-0000000000f1', 'privat', 'gelöscht');
      insert into ticket (titel, beschreibung, kunde_id) values ('Frau Altlast ruft an', 'geheim', '00000000-0000-0000-0077-0000000000f1');
      insert into auftrag (id, kunde_id) values ('00000000-0000-0000-0077-0000000000f2', '00000000-0000-0000-0077-0000000000f1');
      insert into fahrzeugcheck (auftrag_id, art, punkte) values ('00000000-0000-0000-0077-0000000000f2', 'annahme', '{"oel":{"s":"ok","notiz":"Altlast"}}');
      select werkstatt_intern.trigger_schalten(false);
      update kunde set anonymisiert_am = now() where id = '00000000-0000-0000-0077-0000000000f1';
      select werkstatt_intern.trigger_schalten(true)`)
    assert.equal((await db.query('select titel from ticket')).rows[0].titel, 'Frau Altlast ruft an', 'Ausgangslage wie nach dem alten Löschvorgang')
    for (const m of ['077_durchsicht.sql', '078_gueltige_werte.sql']) await db.exec(fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', m), 'utf8'))
    assert.deepEqual((await db.query('select titel, beschreibung from ticket')).rows, [{ titel: 'gelöscht', beschreibung: null }])
    assert.equal((await db.query("select count(*)::int n from audit_log where neu::text like '%Altlast%' or alt::text like '%Altlast%'")).rows[0].n, 0)
    await assert.rejects(db.exec("update audit_log set tabelle = 'x'"), /nur angefügt/)
  } finally { await db.close() }
})
