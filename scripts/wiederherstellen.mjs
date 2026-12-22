// Sicherung zurückspielen: prüft die Datei und schreibt daraus ein SQL-Skript und die Belege in einen Ordner.
// Verändert selbst keine Datenbank. Aufruf: node scripts/wiederherstellen.mjs <sicherung.zip> [zielordner]
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import { brauchtPasswort, sicherungPruefen } from '../supabase/functions/datensicherung/kern.js'

/** Konten gehören zum jeweiligen Supabase-Projekt, Sperren zur jetzigen Lage: beides bleibt, wie es im Ziel ist */
export const NICHT_EINSPIELEN = ['mitarbeiter_zugang', 'sicherheit']
const text = (s) => `'${s.replaceAll("'", "''")}'`

const KOPF = `-- Wiederherstellung einer Datensicherung der Werkstatt-App. Alles oder nichts: Bei einem Fehler bleibt die Datenbank unverändert.
begin;
set local standard_conforming_strings = on;
set local statement_timeout = 0;
do $$ begin
  if to_regclass('public.kunde') is null then raise exception 'Zuerst alle Migrationen einspielen.'; end if;
  if exists (select 1 from public.kunde) or exists (select 1 from public.rechnung) or exists (select 1 from public.auftrag) or exists (select 1 from public.zahlung) then
    raise exception 'Abbruch: Die Datenbank enthält schon Daten. Zurückspielen geht nur in ein leeres Projekt.';
  end if;
end $$;
-- Auslöser ruhen, sonst würden Nummern neu vergeben und Protokolle doppelt geschrieben
set local session_replication_role = replica;
create function pg_temp.einspielen(p_tabelle text, p_zeilen jsonb) returns void language plpgsql as $$
declare spalten text; fremd text;
begin
  if to_regclass('public.' || quote_ident(p_tabelle)) is null then raise exception 'Tabelle % fehlt. Zuerst alle Migrationen einspielen.', p_tabelle; end if;
  select string_agg(k, ', ') into fremd from jsonb_object_keys(p_zeilen -> 0) k
   where not exists (select 1 from information_schema.columns c where c.table_schema = 'public' and c.table_name = p_tabelle and c.column_name = k);
  if fremd is not null then raise exception 'Tabelle %: Spalte % fehlt. Zuerst alle Migrationen einspielen.', p_tabelle, fremd; end if;
  select string_agg(quote_ident(c.column_name), ', ') into spalten from information_schema.columns c
   where c.table_schema = 'public' and c.table_name = p_tabelle and c.is_generated = 'NEVER' and (p_zeilen -> 0) ? c.column_name;
  execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1)', p_tabelle, spalten, spalten, p_tabelle) using p_zeilen;
end $$;
create function pg_temp.anzahl(p_tabelle text, p_soll bigint) returns void language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from public.%I', p_tabelle) into n;
  if n <> p_soll then raise exception 'Tabelle %: % statt % Datensätze', p_tabelle, n, p_soll; end if;
end $$;
`
const FUSS = `
-- Zähler hinter die höchste vergebene Nummer stellen
do $$
declare s record; hoch bigint;
begin
  for s in select c.table_name t, c.column_name k, pg_get_serial_sequence('public.' || quote_ident(c.table_name), c.column_name) seq
             from information_schema.columns c where c.table_schema = 'public' and c.is_identity = 'YES' loop
    execute format('select max(%I) from public.%I', s.k, s.t) into hoch;
    if hoch is not null then perform setval(s.seq, hoch); end if;
  end loop;
end $$;
-- Verweise ins Leere melden (die Prüfung ruhte beim Einspielen)
do $$
declare f record; n bigint;
begin
  for f in select o.conname, o.conrelid::regclass k, o.confrelid::regclass e,
                  (select string_agg(format('k.%I is not null', a.attname), ' and ') from unnest(o.conkey) x join pg_attribute a on a.attrelid = o.conrelid and a.attnum = x) voll,
                  (select string_agg(format('e.%I = k.%I', b.attname, a.attname), ' and ') from unnest(o.conkey, o.confkey) x(i, j)
                     join pg_attribute a on a.attrelid = o.conrelid and a.attnum = i join pg_attribute b on b.attrelid = o.confrelid and b.attnum = j) gleich
             from pg_constraint o where o.contype = 'f' and o.connamespace = 'public'::regnamespace loop
    execute format('select count(*) from %s k where %s and not exists (select 1 from %s e where %s)', f.k, f.voll, f.e, f.gleich) into n;
    if n > 0 then raise warning '% Datensätze in % verweisen auf fehlende Einträge in %', n, f.k, f.e; end if;
  end loop;
end $$;
set local session_replication_role = origin;
select werkstatt_intern.ereignis('wiederherstellung', `

/** @param {{ manifest: any, zip: any }} s geprüfte Sicherung aus sicherungPruefen */
export async function wiederherstellungSql({ manifest, zip }, paket = 500) {
  const teile = [KOPF]
  for (const { name, datensaetze } of manifest.tabellen) {
    if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Ungültiger Tabellenname: ${name}`)
    if (NICHT_EINSPIELEN.includes(name)) continue
    const zeilen = JSON.parse(await zip.file(`daten/${name}.json`).async('string'))
    teile.push(`\n-- ${name}\ndo $$ begin if to_regclass('public.${name}') is null then raise exception 'Tabelle ${name} fehlt. Zuerst alle Migrationen einspielen.'; end if; end $$;\ndelete from public."${name}";\n`)
    for (let i = 0; i < zeilen.length; i += paket) teile.push(`select pg_temp.einspielen('${name}', ${text(JSON.stringify(zeilen.slice(i, i + paket)))}::jsonb);\n`)
    teile.push(`select pg_temp.anzahl('${name}', ${Number(datensaetze)});\n`)
  }
  teile.push(FUSS, `${text(`Datensicherung vom ${String(manifest.erstellt_am).slice(0, 10)} zurückgespielt`)}, true);\ncommit;\n`)
  return teile.join('')
}

/** Zielpfad eines Belegs; lehnt Namen ab, die aus dem Ordner herausführen */
export function belegPfad(ziel, name) {
  const wurzel = path.resolve(ziel)
  const voll = path.resolve(wurzel, name)
  if (!name || name.includes('\\') || !voll.startsWith(wurzel + path.sep)) throw new Error(`Ungültiger Dateiname in der Sicherung: ${name}`)
  return voll
}

function passwortFragen() {
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    process.stdout.write('Passwort der Sicherung: ')
    rl._writeToOutput = () => {}
    rl.question('', (p) => { rl.close(); process.stdout.write('\n'); ok(p) })
  })
}

async function main([datei, ziel = 'wiederherstellung']) {
  if (!datei) throw new Error('Aufruf: node scripts/wiederherstellen.mjs <sicherung.zip> [zielordner]')
  if (fs.existsSync(ziel) && fs.readdirSync(ziel).length) throw new Error(`Der Ordner „${ziel}“ ist nicht leer. Bitte einen anderen angeben.`)
  const bytes = new Uint8Array(fs.readFileSync(datei))
  const s = await sicherungPruefen({ bytes, passwort: await brauchtPasswort(bytes, JSZip) ? await passwortFragen() : null, JSZip })
  if (!s.ok) throw new Error(`Die Sicherung ist beschädigt: ${s.fehler.join(', ')}`)
  const sql = await wiederherstellungSql(s)
  fs.mkdirSync(ziel, { recursive: true, mode: 0o700 })
  fs.writeFileSync(path.join(ziel, 'daten.sql'), sql, { mode: 0o600 })
  for (const d of s.manifest.dateien || []) {
    const p = belegPfad(path.join(ziel, 'belege'), d.name)
    fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o700 })
    fs.writeFileSync(p, await s.zip.file(`dateien/belege/${d.name}`).async('uint8array'), { mode: 0o600 })
  }
  console.log(`Sicherung vom ${s.manifest.erstellt_am} ist vollständig: ${s.manifest.datensaetze} Datensätze, ${(s.manifest.dateien || []).length} Belege.`)
  console.log(`Geschrieben nach „${ziel}“. Der Ordner enthält unverschlüsselte Kundendaten: nach dem Einspielen löschen.`)
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1) })
