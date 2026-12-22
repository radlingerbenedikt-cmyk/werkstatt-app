// Frische Testdatenbank in PGlite (echtes PostgreSQL als WebAssembly) mit Supabase-ähnlichen
// Rollen und Standardrechten. Damit laufen die Rechte-/RLS-Blöcke der Migrationen wirklich,
// die in der Browser-Demo (ohne Rollen) übersprungen werden.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

export const SUPABASE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase')

// Nachbildung dessen, was ein frisches Supabase-Projekt vor den Migrationen mitbringt:
// Rollen anon/authenticated/service_role. Bei den Standardrechten für neue Objekte in public
// gibt es zwei Generationen von Projekten:
//  - 'alt': Supabase vergibt automatisch ALLES an anon, authenticated und service_role
//  - 'neu': keine automatischen Rechte („neue Tabellen nicht automatisch freigeben“);
//           ohne ausdrückliches GRANT kommt niemand an Tabellen und Funktionen
// Die Migrationen müssen in beiden Fällen zum selben Ergebnis führen (Test in datenbank.test.js).
const STANDARDRECHTE = {
  alt: `
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`,
  neu: `
alter default privileges revoke execute on functions from public;
`,
}
const SUPABASE_GRUNDLAGE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase-Auth: Benutzer, auth.uid() aus den JWT-Claims (wie PostgREST sie setzt), Rolle authenticator
create role authenticator nologin noinherit;
grant anon, authenticated, service_role to authenticator;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, created_at timestamptz default now(), last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $f$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'))::uuid
$f$;
create table auth.mfa_factors (id uuid primary key default gen_random_uuid(), user_id uuid not null, factor_type text default 'totp', status text not null);
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
create schema storage;
-- Wie bei Supabase: Größen-/Typgrenzen am Bucket (durchgesetzt von der Storage-API), RLS auf objects
create table storage.buckets (id text primary key, name text, public boolean default false,
  file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid,
  created_at timestamptz default now(), updated_at timestamptz default now(), metadata jsonb);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.objects to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated;
grant all on storage.buckets to service_role;
`

export function migrationsDateien() {
  return fs.readdirSync(path.join(SUPABASE_DIR, 'migrations')).filter((f) => /^\d{3}_.*\.sql$/.test(f)).sort()
}

export function sqlTestDateien() {
  return fs.readdirSync(SUPABASE_DIR).filter((f) => /^test(_\d{3})?\.sql$/.test(f)).sort()
}

// Typen so liefern wie PostgREST (JSON): Datum/Zeit als Text, numeric als Zahl
const WIE_POSTGREST = { 1082: (v) => v, 1114: (v) => v, 1184: (v) => v, 1700: (v) => Number(v) }

/** Neue Datenbank mit Supabase-Grundlage und allen Migrationen; vorab = zusätzliches SQL vor den Migrationen */
export async function frischeDatenbank({ bis, rechte = 'neu', vorab = '' } = {}) {
  if (!STANDARDRECHTE[rechte]) throw new Error(`Unbekannte Rechte-Generation: ${rechte}`)
  const db = new PGlite({ parsers: WIE_POSTGREST })
  await db.exec(SUPABASE_GRUNDLAGE + STANDARDRECHTE[rechte] + vorab)
  for (const f of migrationsDateien()) {
    if (bis && f > bis) break
    try {
      await db.exec(fs.readFileSync(path.join(SUPABASE_DIR, 'migrations', f), 'utf8'))
    } catch (e) {
      throw new Error(`Migration ${f}: ${e.message}`)
    }
  }
  if (!bis) await db.exec("set timezone = 'Europe/Berlin'")   // wie bei neuen Verbindungen nach Migration 090
  return db
}

const literal = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`)

/**
 * Führt ein psql-Skript aus. Unterstützt die Teile von psql, die unsere Tests nutzen:
 * Meta-Befehle wie \set/\pset werden ignoriert, \gset speichert die erste Ergebniszeile
 * als Variablen, :'name' setzt sie als SQL-Literal ein. Dollar-Quoting ($$, $tag$) wird beachtet.
 */
export async function psqlAusfuehren(db, skript) {
  const vars = {}
  let puffer = ''
  let dollar = null
  const ausfuehren = async (sql, gset) => {
    const text = sql.replace(/:'([a-z_][a-z0-9_]*)'/gi, (m, n) => {
      if (!(n in vars)) throw new Error(`psql-Variable ${n} nicht gesetzt`)
      return literal(vars[n])
    })
    if (!text.trim()) return
    if (gset) {
      const r = await db.query(text)
      if (r.rows.length !== 1) throw new Error(`\\gset erwartet genau eine Zeile, bekam ${r.rows.length}: ${text.trim().slice(0, 80)}`)
      Object.assign(vars, r.rows[0])
    } else {
      await db.exec(text)
    }
  }
  for (const zeile of skript.split('\n')) {
    if (!dollar && zeile.trim().startsWith('\\')) continue
    for (const m of zeile.matchAll(/\$[a-z_]*\$/gi)) {
      if (!dollar) dollar = m[0]
      else if (m[0] === dollar) dollar = null
    }
    if (!dollar && /\\gset\s*$/.test(zeile)) {
      await ausfuehren(puffer + zeile.replace(/\\gset\s*$/, ''), true)
      puffer = ''
      continue
    }
    puffer += zeile + '\n'
    if (!dollar && /;\s*(--.*)?$/.test(zeile)) {
      await ausfuehren(puffer, false)
      puffer = ''
    }
  }
  await ausfuehren(puffer, false)
}
