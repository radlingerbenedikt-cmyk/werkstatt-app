// Sicherung zurückspielen: prüft die Dateien und schreibt daraus ein SQL-Skript und die Belege in einen Ordner. Verändert selbst keine Datenbank.
//   node scripts/wiederherstellen.mjs <sicherung.zip> [zielordner]   Datei aus „Sicherung jetzt erstellen“
//   node scripts/wiederherstellen.mjs --speicher [zielordner]        Nachtsicherung direkt aus dem Speicher (fragt nach den Zugangsdaten)
//   node scripts/wiederherstellen.mjs <ordner> [zielordner]          heruntergeladene Nachtsicherung (Ordner mit saetze/, anlagen/, belege/)
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import { auspacken, bloecke, brauchtPasswort, entschluessler, istVerschluesselt, sha256, sicherungPruefen } from '../supabase/functions/datensicherung/kern.js'
import { s3 } from '../supabase/functions/_shared/s3.js'

/** Konten gehören zum jeweiligen Supabase-Projekt, Sperren zur jetzigen Lage: beides bleibt, wie es im Ziel ist */
export const NICHT_EINSPIELEN = ['mitarbeiter_zugang', 'sicherheit']
/** Steht für ein Foto oder eine Unterschrift, deren Datei fehlt: Ein fehlendes Bild soll nicht alles andere aufhalten */
const LEERES_BILD = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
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
do $$
declare n bigint;
begin
  select count(*) into n from public.pruefe_hashkette();
  if n > 0 then raise warning 'Prüfkette der Rechnungen: % Auffälligkeiten (bei Sicherungen vor Migration 076 zu erwarten)', n;
  else raise notice 'Prüfkette der Rechnungen: in Ordnung'; end if;
end $$;
set local session_replication_role = origin;
select werkstatt_intern.ereignis('wiederherstellung', `

const mehrere = async (liste, f, zugleich = 8) => {
  const aus = []
  let i = 0
  await Promise.all(Array.from({ length: zugleich }, async () => { while (i < liste.length) { const k = i++; aus[k] = await f(liste[k]) } }))
  return aus
}

/** Datei aus „Sicherung jetzt erstellen“, geprüft mit sicherungPruefen */
export const ausZip = ({ manifest, zip }) => ({
  manifest,
  async *bloecke() {
    for (const { name } of manifest.tabellen) {
      const json = await zip.file(`daten/${name}.json`).async('string')
      // Ab Fassung 2 eine Zeile je Datensatz, die Text bleibt. Ältere Sicherungen haben Nullen hinter dem Komma schon verloren.
      yield { tabelle: name, zeilen: manifest.version >= 2 ? json.slice(2, -2).split(',\n').filter(Boolean) : JSON.parse(json).map((z) => JSON.stringify(z)) }
    }
    yield { tabelle: '~belege', zeilen: (manifest.dateien || []).map(({ name }) => JSON.stringify({ name, objekt: name })) }
  },
  beleg: (objekt) => zip.file(`dateien/belege/${objekt}`).async('uint8array'),
})

/** Vollständige Sätze der Nachtsicherung, neueste zuerst. speicher: { lesen(name, fassung), liste(anfang) } */
export const saetze = async (speicher) => [...new Set((await speicher.liste('saetze/')).map((d) => d.name.match(/^(saetze\/[^/]+)\/inhalt\.wbak$/)?.[1]).filter(Boolean))].sort().reverse()

/** Ein Satz der Nachtsicherung */
export async function ausSpeicher(speicher, passwort, satz) {
  const oeffnen = entschluessler(passwort)
  // Passt die neueste Fassung einer Datei nicht (überschrieben, gelöscht, beschädigt), kommen die älteren an die Reihe
  const holen = async (name, stimmt) => {
    const lesen = async (fassung) => {
      const roh = await speicher.lesen(`${name}.wbak`, fassung)
      // Sonst könnte jemand mit Schreibrecht ein gefälschtes Verzeichnis unverschlüsselt ablegen. Anlagen sichert ihre Prüfsumme.
      if (passwort && !istVerschluesselt(roh) && !name.startsWith('anlagen/')) throw new Error(`${name} ist nicht verschlüsselt und stammt nicht aus dieser Sicherung.`)
      const inhalt = await auspacken(roh, oeffnen)
      if (!await stimmt(inhalt, roh)) throw new Error(`${name}: Prüfsumme stimmt nicht`)
      return inhalt
    }
    try { return await lesen() } catch (e) {
      let grund = e
      for (const { fassung } of await speicher.liste(`${name}.wbak`).catch(() => [])) if (fassung) try { return await lesen(fassung) } catch (x) { grund = x }
      throw grund
    }
  }
  const alsText = (b) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(b)   // ignoreBOM heißt: unsichtbares Zeichen am Anfang einer XML behalten
  const manifest = JSON.parse(alsText(await holen(`${satz}/inhalt`, (b) => JSON.parse(alsText(b)).ordner === satz)))
  return {
    manifest,
    async *bloecke() { for (const t of manifest.teile) yield* bloecke(alsText(await holen(`${satz}/${t.name}`, async (_, roh) => await sha256(roh) === t.sha256))) },
    anlage: async (pruefsumme) => alsText(await holen(`anlagen/${pruefsumme}`, async (b) => await sha256(b) === pruefsumme)),
    beleg: (objekt) => holen(objekt, () => true),
  }
}

/** Heruntergeladene Nachtsicherung */
export const ausOrdner = (wurzel) => ({
  lesen: async (name) => new Uint8Array(fs.readFileSync(belegPfad(wurzel, name))),
  liste: async (anfang) => fs.readdirSync(wurzel, { recursive: true }).map((n) => n.split(path.sep).join('/')).filter((n) => n.startsWith(anfang)).map((name) => ({ name, fassung: null })),
})

/**
 * SQL-Skript stückweise, damit auch viele Gigabyte Fotos durchpassen.
 * bericht sammelt, was der Aufrufer wissen muss: { belege: [{ name, objekt }], anlagen: Anzahl, fehlt: [Namen] }
 */
export async function* wiederherstellungSql(quelle, bericht = {}, paket = 500) {
  Object.assign(bericht, { belege: [], anlagen: 0, fehlt: [] })
  const tabellen = quelle.manifest.tabellen.filter((t) => !NICHT_EINSPIELEN.includes(t.name))
  for (const { name } of tabellen) if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`Ungültiger Tabellenname: ${name}`)
  yield KOPF
  for (const { name } of tabellen) yield `do $$ begin if to_regclass('public.${name}') is null then raise exception 'Tabelle ${name} fehlt. Zuerst alle Migrationen einspielen.'; end if; end $$;\ndelete from public."${name}";\n`

  // Ausgelagerte Felder einsetzen: Der zweite Eintrag mit demselben Namen gewinnt in jsonb
  const fuellen = async (zeile) => {
    let [json, verweise] = zeile.split('\t')
    for (const [spalte, v] of Object.entries(verweise ? JSON.parse(verweise) : {})) {
      const alsJson = v.startsWith('json:')
      let inhalt = null
      try { inhalt = await quelle.anlage(v.slice(-64)); bericht.anlagen++ } catch { bericht.fehlt.push(`anlagen/${v.slice(-64)}`) }
      if (inhalt === null) inhalt = alsJson ? '{}' : /bild|unterschrift/.test(spalte) ? LEERES_BILD : ''
      json = `${json.slice(0, -1)},${JSON.stringify(spalte)}:${alsJson ? inhalt : JSON.stringify(inhalt)}}`
    }
    return json
  }
  for await (const { tabelle, zeilen } of quelle.bloecke()) {
    if (tabelle === '~belege') { bericht.belege.push(...zeilen.map((z) => JSON.parse(z))); continue }
    if (NICHT_EINSPIELEN.includes(tabelle)) continue
    if (!tabellen.some((t) => t.name === tabelle)) throw new Error(`Tabelle ${tabelle} fehlt im Inhaltsverzeichnis`)
    for (let i = 0; i < zeilen.length;) {
      const teil = []
      for (let umfang = 0; i < zeilen.length && teil.length < paket && umfang < 4e6; i++) { teil.push(zeilen[i]); umfang += zeilen[i].length + (zeilen[i].includes('\t') ? 2e5 : 0) }
      yield `select pg_temp.einspielen('${tabelle}', ${text(`[${(await mehrere(teil, fuellen)).join(',')}]`)}::jsonb);\n`
    }
  }
  for (const { name, datensaetze } of tabellen) yield `select pg_temp.anzahl('${name}', ${Number(datensaetze)});\n`
  yield `${FUSS}${text(`Datensicherung vom ${String(quelle.manifest.erstellt_am).slice(0, 10)} zurückgespielt`)}, true);\ncommit;\n`
}

/** Zielpfad eines Belegs; lehnt Namen ab, die aus dem Ordner herausführen */
export function belegPfad(ziel, name) {
  const wurzel = path.resolve(ziel)
  const voll = path.resolve(wurzel, name)
  if (!name || name.includes('\\') || !voll.startsWith(wurzel + path.sep)) throw new Error(`Ungültiger Dateiname in der Sicherung: ${name}`)
  return voll
}

export function fragen(frage, geheim = false) {
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (geheim) rl._writeToOutput = () => {}
    rl.question(geheim ? '' : frage, (p) => { rl.close(); if (geheim) process.stdout.write('\n'); ok(p.trim()) })
    if (geheim) process.stdout.write(frage)   // erst jetzt: question() löscht die Zeile
  })
}

async function nachtsicherung(ordner) {
  const speicher = ordner ? ausOrdner(ordner) : s3({ adresse: await fragen('Adresse (https://…): '), bucket: await fragen('Bucket: '), id: await fragen('Schlüssel-ID (mit Leserecht): '), geheim: await fragen('Geheimer Schlüssel: ', true), region: process.env.SICHERUNG_S3_REGION })
  const alle = await saetze(speicher)
  if (!alle.length) throw new Error('Keine vollständige Nachtsicherung gefunden.')
  alle.slice(0, 10).forEach((s, i) => console.log(`  ${i + 1}  ${s.slice(7, 17)}, ${s.slice(18, 20)}:${s.slice(20, 22)} Uhr (Weltzeit)`))
  const satz = alle[(Number(await fragen('Welche? Enter = 1, die neueste: ')) || 1) - 1]
  if (!satz) throw new Error('Diese Nummer gibt es nicht.')
  return ausSpeicher(speicher, await fragen('Passwort der Sicherung (SICHERUNG_PASSWORT): ', true), satz)
}

async function zipDatei(datei) {
  const bytes = new Uint8Array(fs.readFileSync(datei))
  const s = await sicherungPruefen({ bytes, passwort: await brauchtPasswort(bytes, JSZip) ? await fragen('Passwort der Sicherung: ', true) : null, JSZip })
  if (!s.ok) throw new Error(`Die Sicherung ist beschädigt: ${s.fehler.join(', ')}`)
  return ausZip(s)
}

/** Schreibt daten.sql und belege/ in den Zielordner */
export async function schreiben(quelle, ziel, status = () => {}) {
  const bericht = {}
  fs.mkdirSync(ziel, { recursive: true, mode: 0o700 })
  const datei = fs.openSync(path.join(ziel, 'daten.sql'), 'w', 0o600)
  for await (const stueck of wiederherstellungSql(quelle, bericht)) { fs.writeSync(datei, stueck); status(`${bericht.anlagen} Fotos und Unterschriften …`) }
  fs.closeSync(datei)
  let n = 0
  await mehrere(bericht.belege, async ({ name, objekt }) => {
    status(`Beleg ${++n}/${bericht.belege.length} …`)
    const p = belegPfad(path.join(ziel, 'belege'), name)
    let inhalt
    try { inhalt = await quelle.beleg(objekt) } catch { bericht.fehlt.push(name); return }
    fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o700 })
    fs.writeFileSync(p, inhalt, { mode: 0o600 })
  })
  return bericht
}

async function main([was, ziel = 'wiederherstellung']) {
  if (!was) throw new Error('Aufruf: node scripts/wiederherstellen.mjs <sicherung.zip | --speicher | ordner> [zielordner]')
  if (fs.existsSync(ziel) && fs.readdirSync(ziel).length) throw new Error(`Der Ordner „${ziel}“ ist nicht leer. Bitte einen anderen angeben.`)
  if (was !== '--speicher' && !fs.existsSync(was)) throw new Error(`„${was}“ gibt es nicht.`)
  const quelle = was === '--speicher' ? await nachtsicherung() : fs.statSync(was).isDirectory() ? await nachtsicherung(was) : await zipDatei(was)
  const { manifest } = quelle
  let zuletzt
  const b = await schreiben(quelle, ziel, (t) => { if (process.stdout.isTTY && t !== zuletzt) process.stdout.write(`\r\x1b[K${zuletzt = t}`) })
  if (process.stdout.isTTY) process.stdout.write('\r\x1b[K')
  console.log(`Sicherung vom ${manifest.erstellt_am}: ${manifest.datensaetze} Datensätze, ${b.anlagen} ausgelagerte Fotos und Unterschriften, ${b.belege.length} Belege.`)
  if (b.fehlt.length) console.log(`ACHTUNG, ${b.fehlt.length} Dateien fehlen oder sind beschädigt: ${b.fehlt.slice(0, 20).join(', ')}${b.fehlt.length > 20 ? ' …' : ''}`)
  if (manifest.geaendert) console.log('Während dieser Sicherung wurde gearbeitet. Einzelne Datensätze können nicht zusammenpassen.')
  console.log(`Geschrieben nach „${ziel}“. Der Ordner enthält unverschlüsselte Kundendaten: nach dem Einspielen löschen.`)
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1) })
