/**
 * Datensicherung – gemeinsamer Kern für App (Browser) und Edge Function (Deno).
 * Ergebnis: ZIP mit einer JSON-Datei je Tabelle + manifest.json (Anzahl + SHA-256 je Datei).
 * Optional mit Passwort verschlüsselt (AES-256-GCM, Schlüssel per PBKDF2-SHA256).
 *
 * Verschlüsselt: die ZIP wird mit AES verschlüsselt („sicherung.wbak“:  "WBAK2\n" | salt (16) | iv (12) | Chiffretext)
 * und zusammen mit einer Erklärung wieder in eine normale ZIP gepackt – so lässt sie sich überall speichern.
 */
const MAGIC = new TextEncoder().encode('WBAK2\n')
const ITER = { 1: 310000, 2: 600000 }     // WBAK1 = Sicherungen vor Migration 074, bleiben lesbar
export const MIN_PASSWORT = 12

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
export async function sha256(daten) {
  const bytes = typeof daten === 'string' ? new TextEncoder().encode(daten) : daten
  return hex(await crypto.subtle.digest('SHA-256', bytes))
}

async function schluessel(passwort, salt, stufe) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER[stufe], hash: 'SHA-256' }, basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function verschluesseln(bytes, passwort) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(passwort, salt, 2), bytes))
  const out = new Uint8Array(MAGIC.length + 28 + ct.length)
  out.set(MAGIC, 0); out.set(salt, MAGIC.length); out.set(iv, MAGIC.length + 16); out.set(ct, MAGIC.length + 28)
  return out
}

/** 0 = nicht verschlüsselt, sonst Stufe des Formats */
function stufeVon(bytes) {
  const kopf = new TextDecoder().decode(bytes.slice(0, MAGIC.length))
  return kopf === 'WBAK2\n' ? 2 : kopf === 'WBAK1\n' ? 1 : 0
}
export const istVerschluesselt = (bytes) => stufeVon(bytes) > 0

export async function entschluesseln(bytes, passwort) {
  if (!istVerschluesselt(bytes)) return bytes
  if (!passwort) throw new Error('Die Sicherung ist verschlüsselt – bitte Passwort angeben.')
  const salt = bytes.slice(MAGIC.length, MAGIC.length + 16)
  const iv = bytes.slice(MAGIC.length + 16, MAGIC.length + 28)
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await schluessel(passwort, salt, stufeVon(bytes)), bytes.slice(MAGIC.length + 28)))
  } catch {
    throw new Error('Passwort falsch oder Datei beschädigt.')
  }
}

const LIESMICH = `Datensicherung der Werkstatt-App
================================
daten/<tabelle>.json  – alle Datensätze der Tabelle als JSON
dateien/belege/…       – Rechnungs-PDFs und Belege (falls mitgesichert)
manifest.json         – Zeitpunkt, Firma, Anzahl und SHA-256 je Datei

Prüfen: In der App unter Einstellungen → Datensicherung → „Sicherung prüfen“.
Zurückspielen: node scripts/wiederherstellen.mjs <datei> (Anleitung im README, Abschnitt „Wiederherstellen“).
Die Dateien sind normales JSON und lassen sich mit jedem Programm lesen.
Aufbewahren: an einem zweiten Ort (USB-Stick, Cloud, Steuerberater).
`

/**
 * tabellen: Liste der Tabellennamen; laden: async (tabelle) => Datensätze[];
 * JSZip: JSZip-Klasse (Browser: import, Deno: npm:jszip)
 * @param {{ tabellen: string[], laden: (t: string) => Promise<any[]>, JSZip: any, info?: Record<string, unknown>,
 *           dateien?: { liste: () => Promise<string[]>, laden: (name: string) => Promise<Uint8Array> } | null,
 *           passwort?: string | null, status?: (text: string) => void }} o
 */
export async function sicherungErstellen({ tabellen, laden, JSZip, info = {}, dateien = null, passwort = null, status = () => {} }) {
  const zip = new JSZip()
  /** @type {Record<string, any> & { tabellen: any[] }} */
  const manifest = { format: 'werkstatt-sicherung', version: 1, erstellt_am: new Date().toISOString(), ...info, tabellen: [] }
  let i = 0
  for (const t of tabellen) {
    status(`Sichere ${t} (${++i}/${tabellen.length}) …`)
    const rows = await laden(t)
    const json = JSON.stringify(rows)
    zip.file(`daten/${t}.json`, json)
    manifest.tabellen.push({ name: t, datensaetze: rows.length, bytes: json.length, sha256: await sha256(json) })
  }
  manifest.datensaetze = manifest.tabellen.reduce((s, t) => s + t.datensaetze, 0)
  if (dateien) {
    manifest.dateien = []
    const namen = await dateien.liste()
    for (const [n, name] of namen.entries()) {
      status(`Sichere Beleg ${n + 1}/${namen.length} …`)
      const inhalt = await dateien.laden(name)
      zip.file(`dateien/belege/${name}`, inhalt)
      manifest.dateien.push({ name, bytes: inhalt.length, sha256: await sha256(inhalt) })
    }
  }
  zip.file('manifest.json', JSON.stringify(manifest, null, 2))
  zip.file('LIESMICH.txt', LIESMICH)
  status('Packe Sicherung …')
  let bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 6 } })
  if (passwort) {
    status('Verschlüssele …')
    const aussen = new JSZip()
    aussen.file('sicherung.wbak', await verschluesseln(bytes, passwort))
    aussen.file('LIESMICH.txt', `Verschlüsselte Datensicherung der Werkstatt-App (${manifest.firma || ''}, ${manifest.erstellt_am}).\n` +
      'Die Daten stecken in sicherung.wbak (AES-256). Öffnen und prüfen: App → Einstellungen → Datensicherung → „Sicherung prüfen“, mit dem Passwort.\n')
    bytes = await aussen.generateAsync({ type: 'uint8array', compression: 'STORE' })
  }
  return { bytes, manifest, sha256: await sha256(bytes), verschluesselt: !!passwort }
}

/** Sicherung öffnen und jede Datei gegen das Manifest prüfen */
/** Ist die Datei (ZIP mit sicherung.wbak oder rohe .wbak) verschlüsselt? */
export async function brauchtPasswort(bytes, JSZip) {
  if (istVerschluesselt(bytes)) return true
  try { return !!(await JSZip.loadAsync(bytes)).file('sicherung.wbak') } catch { return false }
}

export async function sicherungPruefen({ bytes, passwort, JSZip }) {
  let zip
  try { zip = await JSZip.loadAsync(await entschluesseln(bytes, passwort)) } catch (e) {
    if (/Passwort/.test(e.message)) throw e
    throw new Error('Keine gültige Sicherungsdatei.')
  }
  const innen = zip.file('sicherung.wbak')
  if (innen) {
    try { zip = await JSZip.loadAsync(await entschluesseln(await innen.async('uint8array'), passwort)) } catch (e) {
      if (/Passwort/.test(e.message)) throw e
      throw new Error('Keine gültige Sicherungsdatei.')
    }
  }
  const mf = zip.file('manifest.json')
  if (!mf) throw new Error('manifest.json fehlt – keine Sicherung der Werkstatt-App.')
  const manifest = JSON.parse(await mf.async('string'))
  const fehler = []
  for (const t of manifest.tabellen || []) {
    const f = zip.file(`daten/${t.name}.json`)
    if (!f) { fehler.push(`${t.name}: Datei fehlt`); continue }
    const json = await f.async('string')
    if (await sha256(json) !== t.sha256) fehler.push(`${t.name}: Prüfsumme stimmt nicht`)
    else if (JSON.parse(json).length !== t.datensaetze) fehler.push(`${t.name}: Anzahl stimmt nicht`)
  }
  for (const d of manifest.dateien || []) {
    const f = zip.file(`dateien/belege/${d.name}`)
    if (!f) fehler.push(`${d.name}: Datei fehlt`)
    else if (await sha256(await f.async('uint8array')) !== d.sha256) fehler.push(`${d.name}: Prüfsumme stimmt nicht`)
  }
  return { ok: fehler.length === 0, fehler, manifest, zip }
}

/** Tabellen, deren Schlüssel nicht einfach „id“ heißt (Abgleich mit der Datenbank in tests/sicherung.test.js) */
export const SCHLUESSEL = {
  fahrzeuguebergabe: ['auftrag_id'], freigabe_vertrag: ['freigabe_id'], lieferant_artikel: ['lieferant_id', 'bestellnr'], loeschfrist: ['art'],
  meldung_stand: ['benutzer'], mitarbeiter_zugang: ['user_id'], nummernkreis: ['typ'], portal_foto_freigabe: ['foto_id'], uebersicht: ['benutzer'],
}

/**
 * Alle Zeilen einer Tabelle seitenweise holen (supabase-js).
 * Immer in Schlüsselreihenfolge: Ohne feste Reihenfolge darf die Datenbank jede Seite anders sortieren, Zeilen fehlen dann oder kommen doppelt.
 * Ende erst bei leerer Seite: Der Server kann weniger Zeilen je Seite liefern als verlangt („Max rows“ in Supabase).
 */
export function ladenMitSupabase(supabase, seite = 1000) {
  return async (t) => {
    const alle = []
    const spalten = SCHLUESSEL[t] || ['id']
    for (;;) {
      let anfrage = supabase.from(t).select('*')
      for (const s of spalten) anfrage = anfrage.order(s, { ascending: true })
      // Ein Schlüssel: hinter der letzten Zeile weiterlesen, so stören gleichzeitige Änderungen nicht
      if (spalten.length === 1 && alle.length) anfrage = anfrage.gt(spalten[0], alle[alle.length - 1][spalten[0]])
      const von = spalten.length === 1 ? 0 : alle.length
      const { data, error } = await anfrage.range(von, von + seite - 1)
      if (error?.code === '42501') {   // für die App gesperrte Tabelle: eigener Weg nur für Chefs (Migration 069)
        const g = await supabase.rpc('sicherung_geschuetzt', { p_tabelle: t })
        if (g.error) throw new Error(`${t}: ${g.error.code === 'PGRST202' ? 'Bitte zuerst Migration 069 einspielen.' : g.error.message}`)
        return g.data
      }
      if (error) throw new Error(`${t}: ${error.message}`)
      if (!data.length) return alle
      alle.push(...data)
    }
  }
}

/** Belege und Rechnungs-PDFs aus dem Speicherbereich „belege“ */
export function belegeMitSupabase(supabase, seite = 1000) {
  const speicher = supabase.storage.from('belege')
  const ordner = async (pfad) => {
    const namen = []
    for (let offset = 0; ;) {
      const { data, error } = await speicher.list(pfad, { limit: seite, offset, sortBy: { column: 'name', order: 'asc' } })
      if (error) throw new Error(`Belege: ${error.message}`)
      if (!data.length) return namen
      for (const d of data) {
        const voll = pfad ? `${pfad}/${d.name}` : d.name
        if (d.id) namen.push(voll)
        else namen.push(...await ordner(voll))
      }
      offset += data.length
    }
  }
  return {
    liste: () => ordner(''),
    laden: async (name) => {
      const { data, error } = await speicher.download(name)
      if (error || !data) throw new Error(`Beleg ${name}: ${error?.message || 'nicht lesbar'}`)
      return new Uint8Array(await data.arrayBuffer())
    },
  }
}
