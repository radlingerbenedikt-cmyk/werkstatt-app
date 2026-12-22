/**
 * DEMO-MODUS: echte PostgreSQL-Datenbank im Browser (PGlite) mit demselben
 * Schema wie in Supabase – inkl. aller GoBD-Trigger. Dieser Baustein übersetzt
 * die Supabase/PostgREST-Anfragen der App in SQL. In der echten App ungenutzt.
 */
import { PGlite } from '@electric-sql/pglite'
import schemaSql from '../../supabase/migrations/001_schema.sql?raw'
import seedSql from './seed.sql?raw'
import migration003 from '../../supabase/migrations/003_erechnung_import.sql?raw'
import migration004 from '../../supabase/migrations/004_bank.sql?raw'
import migration005 from '../../supabase/migrations/005_versand.sql?raw'
import migration006 from '../../supabase/migrations/006_datev.sql?raw'
import migration007 from '../../supabase/migrations/007_datenuebernahme.sql?raw'
import migration008 from '../../supabase/migrations/008_hu_abrechnung.sql?raw'
import migration009 from '../../supabase/migrations/009_checkin.sql?raw'
import migration010 from '../../supabase/migrations/010_paket1.sql?raw'
import seedPaket1 from './seed-paket1.sql?raw'
import migration011 from '../../supabase/migrations/011_kunden_binden.sql?raw'
import seedPaket2 from './seed-paket2.sql?raw'
import migration012 from '../../supabase/migrations/012_paket3.sql?raw'
import seedPaket3 from './seed-paket3.sql?raw'
import migration013 from '../../supabase/migrations/013_offline_push.sql?raw'
import migration014 from '../../supabase/migrations/014_chat.sql?raw'
import migration015 from '../../supabase/migrations/015_stufe1.sql?raw'
import migration016 from '../../supabase/migrations/016_stufe2.sql?raw'
import migration017 from '../../supabase/migrations/017_api_schutz.sql?raw'
import migration019 from '../../supabase/migrations/019_betriebssicherheit.sql?raw'
import migration018 from '../../supabase/migrations/018_gobd_festschreibung.sql?raw'
import migration020 from '../../supabase/migrations/020_tagescockpit.sql?raw'
import seedCockpit from './seed-cockpit.sql?raw'
import seedStufe2 from './seed-stufe2.sql?raw'

let ready = null
let meta = null

/* Startfortschritt für die Ladeanzeige */
const hoerer = new Set()
export let demoStatus = 'Starte …'
function status(t) { demoStatus = t; for (const h of hoerer) h(t) }
export function aufStatus(h) { hoerer.add(h); return () => hoerer.delete(h) }

const mitZeitlimit = (p, ms, fehler) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(fehler)), ms))])

const NAME = /^[a-z_][a-z0-9_]*$/
const id = (n) => {
  if (!NAME.test(n)) throw new Error(`Ungültiger Name: ${n}`)
  return `"${n}"`
}

async function ladeMeta(db) {
  const fks = (await db.query(`
    select c.conrelid::regclass::text as von, c.confrelid::regclass::text as nach, a.attname as spalte
      from pg_constraint c
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
     where c.contype = 'f' and c.connamespace = 'public'::regnamespace`)).rows
  const funcs = Object.fromEntries((await db.query(`
    select p.proname, p.proretset, t.typtype
      from pg_proc p join pg_type t on t.oid = p.prorettype
     where p.pronamespace = 'public'::regnamespace`)).rows.map((f) => [f.proname, f]))
  return { fks, funcs }
}

/**
 * Manche Hoster liefern die .data-Datei von PGlite nicht aus. Der Demo-Build legt sie
 * deshalb zusätzlich gzip+base64-kodiert als pglite-data.gz.txt neben die Seite.
 */
async function ladeFsBundle() {
  try {
    const res = await fetch(new URL('./pglite-data.gz.txt', document.baseURI))
    if (!res.ok) return undefined
    const b64 = (await res.text()).trim()
    if (!/^[A-Za-z0-9+/=]+$/.test(b64.slice(0, 200))) return undefined
    const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
    const stream = new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))
    return await new Response(stream).blob()
  } catch {
    return undefined
  }
}


import migration021 from '../../supabase/migrations/021_assistent_schutz.sql?raw'
import migration022 from '../../supabase/migrations/022_aktion_plan.sql?raw'
import seedAktionPlan from './seed-aktion-plan.sql?raw'
import migration023 from '../../supabase/migrations/023_kapazitaet.sql?raw'
import seedKapazitaet from './seed-kapazitaet.sql?raw'
import seedLeihwagen from './seed-leihwagen.sql?raw'
import migration024 from '../../supabase/migrations/024_unternehmer.sql?raw'
import migration025 from '../../supabase/migrations/025_monatsvergleich.sql?raw'
import seedUnternehmer from './seed-unternehmer.sql?raw'
import migration026 from '../../supabase/migrations/026_rentabilitaet.sql?raw'
import migration027 from '../../supabase/migrations/027_bestellbedarf.sql?raw'
import migration028 from '../../supabase/migrations/028_lagercontrolling.sql?raw'
import migration029 from '../../supabase/migrations/029_retouren.sql?raw'
import migration030 from '../../supabase/migrations/030_dienstleistung.sql?raw'
import migration031 from "../../supabase/migrations/031_portal_servicehistorie.sql?raw"
import migration033 from "../../supabase/migrations/033_portal_freigaben.sql?raw"
import migration032 from "../../supabase/migrations/032_portal_termine.sql?raw"
import migration034 from "../../supabase/migrations/034_portal_fotos.sql?raw"
import migration035 from "../../supabase/migrations/035_fahrzeuguebergabe.sql?raw"
import migration036 from "../../supabase/migrations/036_portal_reifenhotel.sql?raw"
import migration037 from "../../supabase/migrations/037_portal_zahlung.sql?raw"
import migration038 from "../../supabase/migrations/038_kundenbonus.sql?raw"
import migration039 from "../../supabase/migrations/039_portal_sicherheit.sql?raw"
import migration040 from "../../supabase/migrations/040_umsatzanalyse.sql?raw"
import migration041 from "../../supabase/migrations/041_fahrzeugtechnik.sql?raw"
import migration042 from "../../supabase/migrations/042_wartungsintervall.sql?raw"
import migration043 from "../../supabase/migrations/043_betriebsstoffe.sql?raw"
import migration044 from "../../supabase/migrations/044_technikarchiv.sql?raw"
import migration045 from "../../supabase/migrations/045_smartoffice.sql?raw"
import migration046 from "../../supabase/migrations/046_office_kommunikation.sql?raw"
import migration047 from "../../supabase/migrations/047_qualitaet.sql?raw"
import migration048 from "../../supabase/migrations/048_planungsarchiv.sql?raw"
import migration049 from "../../supabase/migrations/049_wareneingang_auftrag.sql?raw"
import migration050 from "../../supabase/migrations/050_api_schutz_2.sql?raw"
import migration051 from "../../supabase/migrations/051_zeit_idempotent.sql?raw"
import migration052 from "../../supabase/migrations/052_freigabe_frage_ablauf.sql?raw"
import migration053 from "../../supabase/migrations/053_belege_speicher.sql?raw"
import migration054 from "../../supabase/migrations/054_mitarbeiter_zugang.sql?raw"
import migration055 from "../../supabase/migrations/055_rechte_ausdruecklich.sql?raw"
import migration056 from "../../supabase/migrations/056_zugang_protokoll.sql?raw"
import migration057 from "../../supabase/migrations/057_push_endpunkt.sql?raw"
import migration058 from "../../supabase/migrations/058_belege_automatisch.sql?raw"
import migration059 from "../../supabase/migrations/059_fin_eindeutig.sql?raw"
import migration060 from "../../supabase/migrations/060_leihwagen_dokumente.sql?raw"
import migration061 from "../../supabase/migrations/061_altteil_steuersaetze.sql?raw"
import migration062 from "../../supabase/migrations/062_ansichten_schutz.sql?raw"
import migration063 from "../../supabase/migrations/063_teilebestellung.sql?raw"
import migration064 from "../../supabase/migrations/064_teilebestellung_haerten.sql?raw"
import migration065 from "../../supabase/migrations/065_schutzebenen.sql?raw"
import migration066 from "../../supabase/migrations/066_altteile_einzelzuordnung.sql?raw"
import migration067 from "../../supabase/migrations/067_datenschutz.sql?raw"
import migration068 from "../../supabase/migrations/068_impressum_widerruf.sql?raw"
import migration069 from "../../supabase/migrations/069_alarm_grenzen.sql?raw"
import migration070 from "../../supabase/migrations/070_eigene_pruefung.sql?raw"
import migration071 from "../../supabase/migrations/071_tickets_neuigkeiten.sql?raw"
import migration072 from "../../supabase/migrations/072_loeschrechte_kontoalarm.sql?raw"
import migration073 from "../../supabase/migrations/073_notsperre_zeiten.sql?raw"
import migration074 from "../../supabase/migrations/074_ueberschreibschutz.sql?raw"
import migration075 from "../../supabase/migrations/075_kundenlink_ablauf.sql?raw"
import migration076 from "../../supabase/migrations/076_nachtsicherung.sql?raw"
import migration077 from "../../supabase/migrations/077_durchsicht.sql?raw"
import migration078 from "../../supabase/migrations/078_gueltige_werte.sql?raw"
import migration079 from "../../supabase/migrations/079_eingaben.sql?raw"
import migration080 from "../../supabase/migrations/080_echtheit.sql?raw"
import migration081 from "../../supabase/migrations/081_abrechnung.sql?raw"
import migration082 from "../../supabase/migrations/082_nachweise.sql?raw"
import migration083 from "../../supabase/migrations/083_verfuegbarkeit.sql?raw"
import migration084 from "../../supabase/migrations/084_plausibel.sql?raw"
import migration085 from "../../supabase/migrations/085_vollstaendig_loeschen.sql?raw"
import migration086 from "../../supabase/migrations/086_nichts_doppelt.sql?raw"
import migration087 from "../../supabase/migrations/087_ganz_oder_gar_nicht.sql?raw"
import migration088 from "../../supabase/migrations/088_in_einem_zug.sql?raw"
import migration089 from "../../supabase/migrations/089_dienst_zugang.sql?raw"
import seedDurchsicht from "./seed-durchsicht.sql?raw"
import seedTickets from "./seed-tickets.sql?raw"
const MIGRATIONEN = () => [migration003, migration004, migration005, migration006, migration007, migration008, migration009, migration010, migration011, migration012, migration013, migration014, migration015, migration016, migration017, migration018, migration019, migration020, migration021, migration022, migration023, migration024, migration025, migration026, migration027, migration028, migration029, migration030, migration031, migration032, migration033, migration034, migration035, migration036, migration037, migration038, migration039, migration040, migration041, migration042, migration043, migration044, migration045, migration046, migration047, migration048, migration049, migration050, migration051, migration052, migration053, migration054, migration055, migration056, migration057, migration058, migration059, migration060, migration061, migration062, migration063, migration064, migration065, migration066, migration067, migration068, migration069, migration070, migration071, migration072, migration073, migration074, migration075, migration076, migration077, migration078, migration079, migration080, migration081, migration082, migration083, migration084, migration085, migration086, migration087, migration088, migration089]
async function migrieren(db) { for (const m of MIGRATIONEN()) await db.exec(m) }
/** Neu aufbauen: Schema → Erweiterungen → 1 Jahr Betrieb → Beispielfälle von heute */
const DEMO_STAND = 'werkstatt-demo v32 (In einem Zug)'
async function aufbauen(db, mitBeispiel) {
  await db.exec(schemaSql)
  await migrieren(db)
  await db.exec(`comment on schema public is '${DEMO_STAND}'`)
  if (!mitBeispiel) return
  const { erzeugeHistorie, HILFSFUNKTIONEN } = await import('./historie.js')
  await erzeugeHistorie(db, status, { hilfsfunktionen: HILFSFUNKTIONEN })
  status('Lege Beispielfälle von heute an …')
  await db.exec(seedSql)
  await db.exec(seedPaket1)
  await db.exec(seedPaket2)
  await db.exec(seedPaket3)
  await migrieren(db)
  await db.exec(seedStufe2)
  await db.exec(seedCockpit)
  await db.exec(seedAktionPlan)
  await db.exec(seedKapazitaet)
  await db.exec(seedLeihwagen)
  await db.exec(seedUnternehmer)
  await db.exec(seedTickets)
  await db.exec(seedDurchsicht)
  // Eine ungelesene Rechnung im Posteingang, damit der Zähler im Menü zu sehen ist
  const { beispielERechnung } = await import('./beispiel-erechnung.js')
  const xml = beispielERechnung()
  await db.query("insert into posteingang (nachricht_id, absender, betreff, dateiname, mime_typ, inhalt_base64, groesse) values ('demo-start@teilehandel.example', 'Teilegroßhandel Beispiel <rechnung@teilehandel.example>', 'Ihre Rechnung', 'rechnung.xml', 'application/xml', encode(convert_to($1::text, 'UTF8'), 'base64'), octet_length($1::text))", [xml])
  status('Optimiere Datenbank …')
  await db.exec('vacuum analyze')
}

const IDB_NAME = 'werkstatt-demo'
const LEER_FLAG = 'werkstatt-demo-leer'

/** IndexedDB der Demo löschen (alle Datenbanken, deren Name den Demo-Namen enthält) */
async function idbLoeschen() {
  let namen = [`/pglite/${IDB_NAME}`]
  try { if (indexedDB.databases) namen = (await indexedDB.databases()).map((d) => d.name).filter((n) => n && n.includes(IDB_NAME)) } catch { /* ältere Browser */ }
  await Promise.all(namen.map((n) => new Promise((ok) => { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = () => ok() })))
}

/**
 * Neue Demo-Datenbank: im Arbeitsspeicher aufbauen (schnell), dann als Ganzes
 * in den Browser-Speicher übernehmen. Direkt in IndexedDB zu schreiben wäre ~10× langsamer.
 */
async function frischAufbauen(opt, mitBeispiel) {
  const mem = new PGlite(opt)
  await mem.waitReady
  await aufbauen(mem, mitBeispiel)
  status('Speichere Demo-Daten im Browser …')
  const tar = await mem.dumpDataDir('gzip')
  await mem.close()
  await idbLoeschen()
  const db = new PGlite(`idb://${IDB_NAME}`, { ...opt, loadDataDir: tar })
  await mitZeitlimit(db.waitReady, 60000, 'Speicher gesperrt')
  const t0 = performance.now()
  await db.query('select 1')   // erste Abfrage schreibt alles in IndexedDB
  console.log(`[demo] in Browser-Speicher übernommen: ${Math.round(performance.now() - t0)} ms, ${(tar.size / 1e6).toFixed(1)} MB`)
  return db
}

async function init() {
  status('Lade Datenbank-Software (ca. 12 MB, nur beim ersten Mal) …')
  const fsBundle = await ladeFsBundle()
  const opt = fsBundle ? { fsBundle } : {}
  let db
  let persistent = true
  let hinweis = null
  try {
    status('Öffne gespeicherte Demo-Daten …')
    db = new PGlite(`idb://${IDB_NAME}`, opt)
    // Ist die Demo schon in einem anderen Fenster offen, bleibt der Speicher gesperrt → nach 20 s ohne Speicher starten
    await mitZeitlimit(db.waitReady, 20000, 'Speicher gesperrt')
    const { rows } = await db.query(`select to_regclass('public.firma') is not null as da`)
    let neuBauen = !rows[0].da
    if (!neuBauen) {
      // Alte Demo (vor dem 5-Jahres-Musterbetrieb) einmalig auf die neuen Beispieldaten umstellen
      const alt = await db.query(`select obj_description('public'::regnamespace, 'pg_namespace') is distinct from '${DEMO_STAND}' as alt`).catch(() => ({ rows: [{ alt: false }] }))
      neuBauen = !!alt.rows[0]?.alt
    }
    if (neuBauen) {
      let leer = false
      try { leer = localStorage.getItem(LEER_FLAG) === '1'; localStorage.removeItem(LEER_FLAG) } catch { /* ohne Speicher */ }
      status(leer ? 'Richte leere Datenbank ein …' : 'Richte Datenbank ein und erzeuge 1 Jahr Beispieldaten (ca. 20 Sekunden, nur beim ersten Mal) …')
      await db.close()
      db = await frischAufbauen(opt, !leer)
    } else {
      status('Prüfe Datenbank-Erweiterungen …')
      await migrieren(db)
    }
  } catch (e) {
    persistent = false
    hinweis = /gesperrt/.test(e.message)
      ? 'Die Demo ist vermutlich schon in einem anderen Fenster oder Tab offen. Diese Ansicht läuft deshalb ohne Speichern.'
      : null
    if (!/gesperrt/.test(e.message)) console.warn('Demo-Speicher nicht nutzbar:', e)
    status('Starte Datenbank ohne Speichern …')
    db = new PGlite(opt)
    await db.waitReady
    status('Richte Datenbank ein und erzeuge 1 Jahr Beispieldaten (ca. 20 Sekunden) …')
    await aufbauen(db, true)
  }
  meta = await ladeMeta(db)
  status('Fertig')
  return { db, persistent, hinweis }
}

export function demoDb() {
  if (!ready) ready = init()
  return ready
}

/** Demo komplett neu aufsetzen – mit oder ohne Beispieldaten. Danach Seite neu laden. */
export async function demoZuruecksetzen(mitBeispiel) {
  const { db, persistent } = await demoDb()
  if (!persistent) {
    await db.exec(`drop schema public cascade; create schema public;`)
    await aufbauen(db, mitBeispiel)
    meta = await ladeMeta(db)
    return
  }
  try { if (!mitBeispiel) localStorage.setItem(LEER_FLAG, '1') } catch { /* egal */ }
  await db.close()
  await idbLoeschen()
}

/** Abfrage mit Zeitmessung – langsame Abfragen in der Konsole melden */
async function zeitQuery(db, sql, params) {
  const t0 = performance.now()
  const r = await db.query(sql, params)
  const ms = performance.now() - t0
  if (ms > 400) console.warn(`[demo] langsame Abfrage ${Math.round(ms)} ms:`, sql.slice(0, 300))
  return r
}

/* ---------- PostgREST-Syntax → SQL ---------- */

function splitTop(s) {
  const out = []
  let tiefe = 0
  let quote = false
  let akt = ''
  for (const c of s) {
    if (c === '"') quote = !quote
    if (!quote && c === '(') tiefe++
    if (!quote && c === ')') tiefe--
    if (!quote && tiefe === 0 && c === ',') { out.push(akt.trim()); akt = ''; continue }
    akt += c
  }
  if (akt.trim()) out.push(akt.trim())
  return out
}

const unquote = (v) => (v.length >= 2 && v.startsWith('"') && v.endsWith('"') ? v.slice(1, -1) : v)

function bedingung(alias, spalte, ausdruck, params) {
  let neg = false
  let e = ausdruck
  if (e.startsWith('not.')) { neg = true; e = e.slice(4) }
  const punkt = e.indexOf('.')
  const op = e.slice(0, punkt)
  const wert = e.slice(punkt + 1)
  const col = `${alias}.${id(spalte)}`
  const p = (v) => { params.push(v); return `$${params.length}` }
  let sql
  switch (op) {
    case 'eq': sql = `${col} = ${p(unquote(wert))}`; break
    case 'neq': sql = `${col} <> ${p(unquote(wert))}`; break
    case 'gt': sql = `${col} > ${p(unquote(wert))}`; break
    case 'gte': sql = `${col} >= ${p(unquote(wert))}`; break
    case 'lt': sql = `${col} < ${p(unquote(wert))}`; break
    case 'lte': sql = `${col} <= ${p(unquote(wert))}`; break
    case 'like': sql = `${col}::text like ${p(unquote(wert).replace(/\*/g, '%'))}`; break
    case 'ilike': sql = `${col}::text ilike ${p(unquote(wert).replace(/\*/g, '%'))}`; break
    case 'is': {
      const w = wert.toLowerCase()
      if (!['null', 'true', 'false'].includes(w)) throw new Error('is: ' + wert)
      sql = `${col} is ${w}`
      break
    }
    case 'in': {
      const liste = splitTop(wert.replace(/^\(/, '').replace(/\)$/, '')).map(unquote)
      sql = `${col}::text = any(${p(liste)}::text[])`
      break
    }
    default: throw new Error(`Filter "${op}" im Demo nicht unterstützt`)
  }
  return neg ? `not (${sql})` : sql
}

function where(alias, params, sp) {
  const teile = []
  for (const [k, v] of sp.entries()) {
    if (['select', 'order', 'limit', 'offset', 'columns', 'on_conflict'].includes(k)) continue
    if (k === 'or') {
      const innen = v.replace(/^\(/, '').replace(/\)$/, '')
      const oder = splitTop(innen).map((t) => {
        const i = t.indexOf('.')
        return bedingung(alias, t.slice(0, i), t.slice(i + 1), params)
      })
      teile.push(`(${oder.join(' or ')})`)
    } else {
      teile.push(bedingung(alias, k, v, params))
    }
  }
  return teile.length ? `where ${teile.join(' and ')}` : ''
}

function spalten(alias, liste) {
  return liste.map((c) => (c === '*' ? `${alias}.*` : `${alias}.${id(c)}`)).join(', ')
}

/** select-Parameter inkl. Einbettung (kunde(*), positionen(menge, preis)) */
function selectListe(tabelle, alias, select) {
  const teile = splitTop(select || '*')
  const out = []
  for (const t of teile) {
    const m = t.match(/^([a-z_][a-z0-9_]*)\((.*)\)$/)
    if (!m) { out.push(t === '*' ? `${alias}.*` : `${alias}.${id(t)}`); continue }
    const [, ziel, innen] = m
    const cols = spalten('e0', splitTop(innen || '*'))
    const zuEins = meta.fks.find((f) => f.von === tabelle && f.nach === ziel)
    const zuViele = meta.fks.find((f) => f.von === ziel && f.nach === tabelle)
    if (zuEins) {
      out.push(`(select row_to_json(e) from (select ${cols} from ${id(ziel)} e0 where e0.id = ${alias}.${id(zuEins.spalte)}) e) as ${id(ziel)}`)
    } else if (zuViele) {
      out.push(`(select coalesce(json_agg(e), '[]'::json) from (select ${cols} from ${id(ziel)} e0 where e0.${id(zuViele.spalte)} = ${alias}.id) e) as ${id(ziel)}`)
    } else {
      throw new Error(`Keine Beziehung ${tabelle} → ${ziel}`)
    }
  }
  return out.join(', ')
}

function orderBy(alias, order) {
  if (!order) return ''
  return 'order by ' + order.split(',').map((o) => {
    const [col, ...mods] = o.split('.')
    let s = `${alias}.${id(col)}`
    if (mods.includes('desc')) s += ' desc'
    if (mods.includes('asc')) s += ' asc'
    if (mods.includes('nullsfirst')) s += ' nulls first'
    if (mods.includes('nullslast')) s += ' nulls last'
    return s
  }).join(', ')
}

const json = (status, body) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

// Listen aus Text/Zahlen → PostgreSQL-Array (text[]), alles andere Objektartige → JSON
const sqlWert = (v) => {
  if (Array.isArray(v) && v.every((x) => x === null || typeof x !== 'object')) return v
  return v !== null && typeof v === 'object' ? JSON.stringify(v) : v
}

async function tabelle(db, method, tab, sp, headers, body) {
  const params = []
  const einzeln = (headers.get('accept') || '').includes('vnd.pgrst.object')
  const mitRueckgabe = (headers.get('prefer') || '').includes('return=representation')
  const sel = (quelle) => `select coalesce(json_agg(r), '[]'::json) as j from (select ${selectListe(tab, 't', sp.get('select'))} from ${quelle} t ${method === 'GET' ? where('t', params, sp) : ''} ${method === 'GET' ? orderBy('t', sp.get('order')) : ''} ${sp.get('limit') ? 'limit ' + Number(sp.get('limit')) : ''} ${sp.get('offset') ? 'offset ' + Number(sp.get('offset')) : ''}) r`

  let sql
  if (method === 'GET') {
    sql = sel(id(tab))
  } else if (method === 'POST') {
    const zeilen = Array.isArray(body) ? body : [body]
    const cols = [...new Set(zeilen.flatMap((z) => Object.keys(z)))]
    const values = zeilen.map((z) => '(' + cols.map((c) => {
      if (!(c in z)) return 'default'
      params.push(sqlWert(z[c]))
      return `$${params.length}`
    }).join(', ') + ')').join(', ')
    sql = `with x as (insert into ${id(tab)} (${cols.map(id).join(', ')}) values ${values} returning *) ${sel('x')}`
  } else if (method === 'PATCH') {
    const sets = Object.entries(body).map(([k, v]) => { params.push(sqlWert(v)); return `${id(k)} = $${params.length}` })
    sql = `with x as (update ${id(tab)} as t set ${sets.join(', ')} ${where('t', params, sp)} returning t.*) ${sel('x')}`
  } else if (method === 'DELETE') {
    sql = `with x as (delete from ${id(tab)} as t ${where('t', params, sp)} returning t.*) ${sel('x')}`
  } else {
    throw new Error('Methode ' + method)
  }

  const rows = (await zeitQuery(db, sql, params)).rows[0].j
  if (method !== 'GET' && !mitRueckgabe) return json(method === 'POST' ? 201 : 204)
  if (einzeln) {
    if (rows.length !== 1) {
      return json(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `${rows.length} rows`, hint: null })
    }
    return json(200, rows[0])
  }
  return json(method === 'POST' ? 201 : 200, rows)
}

async function rpc(db, name, args) {
  const f = meta.funcs[name]
  if (!f) throw new Error(`Funktion ${name} existiert nicht`)
  const params = []
  const argSql = Object.entries(args || {}).map(([k, v]) => { params.push(sqlWert(v)); return `${id(k)} => $${params.length}` }).join(', ')
  const aufruf = `${id(name)}(${argSql})`
  let sql
  if (f.proretset) sql = `select coalesce(json_agg(x), '[]'::json) as j from ${aufruf} x`
  else if (f.typtype === 'c') sql = `select row_to_json(x) as j from ${aufruf} x`
  else sql = `select to_json(${aufruf}) as j`
  const r = (await zeitQuery(db, sql, params)).rows[0].j
  return json(200, r)
}

/** fetch-Ersatz für supabase-js */
export async function demoFetch(input, init = {}) {
  const url = new URL(typeof input === 'string' ? input : input.url)
  const headers = new Headers(init.headers || (typeof input !== 'string' ? input.headers : undefined))
  const method = (init.method || 'GET').toUpperCase()
  if (url.pathname.startsWith('/storage/') || url.pathname.startsWith('/functions/')) {
    return json(404, { message: 'Im Demo nicht verfügbar (braucht Supabase)', error: 'Im Demo nicht verfügbar (braucht Supabase)' })
  }
  if (!url.pathname.startsWith('/rest/v1/')) return json(404, { message: 'Im Demo nicht verfügbar' })
  try {
    const { db } = await demoDb()
    const pfad = url.pathname.replace('/rest/v1/', '')
    const body = init.body ? JSON.parse(init.body) : undefined
    if (pfad.startsWith('rpc/')) return await rpc(db, pfad.slice(4), body)
    return await tabelle(db, method, pfad, url.searchParams, headers, body)
  } catch (e) {
    return json(400, { message: e.message, code: e.code || 'DEMO', details: e.detail || null, hint: e.hint || null })
  }
}
