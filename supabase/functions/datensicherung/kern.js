/**
 * Datensicherung – gemeinsamer Kern für App (Browser), Edge Function (Deno) und scripts/wiederherstellen.mjs (Node).
 *
 * Sicherung von Hand: ZIP mit einer JSON-Datei je Tabelle (eine Zeile je Datensatz) + manifest.json (Anzahl + SHA-256 je Datei).
 * Nachtsicherung: viele kleine Dateien, siehe nacht.js.
 * Die Datensätze bleiben Text und werden nie als Zahl gelesen: Aus 165.40 würde sonst 165.4, und die Prüfkette der Rechnungen passte nicht mehr.
 *
 * Verschlüsselt mit AES-256-GCM, Schlüssel per PBKDF2-SHA256:  "WBAK2\n" | salt (16) | iv (12) | Chiffretext.
 * Eine verschlüsselte ZIP steckt als „sicherung.wbak“ mit einer Erklärung wieder in einer normalen ZIP – so lässt sie sich überall speichern.
 */
const MAGIC = new TextEncoder().encode('WBAK2\n')
const ITER = { 1: 310000, 2: 600000 }     // WBAK1 = Sicherungen vor Migration 074, bleiben lesbar
export const MIN_PASSWORT = 12

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
export async function sha256(daten) {
  const bytes = typeof daten === 'string' ? new TextEncoder().encode(daten) : daten
  return hex(await crypto.subtle.digest('SHA-256', bytes))
}

/** Schlüssel aus dem Passwort. Das kostet mit Absicht Rechenzeit: einmal ableiten, dann für viele Dateien verwenden. */
export async function geheimschluessel(passwort, salz = crypto.getRandomValues(new Uint8Array(16)), stufe = 2) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort), 'PBKDF2', false, ['deriveBits'])
  const roh = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salz, iterations: ITER[stufe], hash: 'SHA-256' }, basis, 256))
  // kennung: daran lässt sich ein geändertes Passwort erkennen, aber kein Schlüssel zurückrechnen
  return { salz, key: await crypto.subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']), kennung: await sha256(new Uint8Array([...roh, 1])) }
}

export async function verschluesseln(bytes, { salz, key }) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))
  const out = new Uint8Array(MAGIC.length + 28 + ct.length)
  out.set(MAGIC, 0); out.set(salz, MAGIC.length); out.set(iv, MAGIC.length + 16); out.set(ct, MAGIC.length + 28)
  return out
}

/** 0 = nicht verschlüsselt, sonst Stufe des Formats */
function stufeVon(bytes) {
  const kopf = new TextDecoder().decode(bytes.slice(0, MAGIC.length))
  return kopf === 'WBAK2\n' ? 2 : kopf === 'WBAK1\n' ? 1 : 0
}
export const istVerschluesselt = (bytes) => stufeVon(bytes) > 0

/** Liefert eine Funktion, die Dateien mit diesem Passwort öffnet. Unverschlüsselte gibt sie unverändert zurück. */
export function entschluessler(passwort) {
  const bekannt = new Map()
  return async (bytes) => {
    const stufe = stufeVon(bytes)
    if (!stufe) return bytes
    if (!passwort) throw new Error('Die Sicherung ist verschlüsselt – bitte Passwort angeben.')
    const salz = bytes.slice(MAGIC.length, MAGIC.length + 16)
    const name = stufe + hex(salz)
    if (!bekannt.has(name)) bekannt.set(name, geheimschluessel(passwort, salz, stufe))
    try {
      return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(MAGIC.length + 16, MAGIC.length + 28) }, (await bekannt.get(name)).key, bytes.slice(MAGIC.length + 28)))
    } catch {
      throw new Error('Passwort falsch oder Datei beschädigt.')
    }
  }
}
export const entschluesseln = (bytes, passwort) => entschluessler(passwort)(bytes)

const strom = async (bytes, wandler) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(wandler)).arrayBuffer())
/** Eine Datei der Nachtsicherung: komprimiert (außer sie ist es schon) und verschlüsselt (falls es ein Passwort gibt) */
export async function packen(inhalt, schluessel = null, dicht = false) {
  let bytes = typeof inhalt === 'string' ? new TextEncoder().encode(inhalt) : inhalt
  if (!dicht) bytes = await strom(bytes, new CompressionStream('gzip'))
  return schluessel ? verschluesseln(bytes, schluessel) : bytes
}
export async function auspacken(bytes, oeffnen) {
  const b = await oeffnen(bytes)
  return b[0] === 0x1f && b[1] === 0x8b ? strom(b, new DecompressionStream('gzip')) : b
}

/** Seite aus der Datenbankfunktion sicherung_seite zerlegen: „=tabelle“, danach je Zeile ein Datensatz */
export function bloecke(text) {
  const alle = []
  for (const z of text ? text.split('\n') : []) {
    if (z[0] === '=') alle.push({ tabelle: z.slice(1), zeilen: [] })
    else alle[alle.length - 1].zeilen.push(z)
  }
  return alle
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
 * seite: async (ab) => { text, weiter } (Datenbankfunktion sicherung_seite); JSZip: JSZip-Klasse
 * @param {{ seite: (ab: any) => Promise<{ text: string, weiter: any }>, JSZip: any, info?: Record<string, unknown>,
 *           dateien?: { liste: () => Promise<string[]>, laden: (name: string) => Promise<Uint8Array> } | null,
 *           passwort?: string | null, status?: (text: string) => void }} o
 */
export async function sicherungErstellen({ seite, JSZip, info = {}, dateien = null, passwort = null, status = () => {} }) {
  const zip = new JSZip()
  /** @type {Record<string, any> & { tabellen: any[] }} */
  const manifest = { format: 'werkstatt-sicherung', version: 2, erstellt_am: new Date().toISOString(), ...info, tabellen: [] }
  const daten = new Map()
  let ab = null
  do {
    status(ab ? `Sichere ${ab.tabelle} …` : 'Sichere Daten …')
    const s = await seite(ab)
    for (const b of bloecke(s.text)) daten.set(b.tabelle, (daten.get(b.tabelle) || []).concat(b.zeilen))
    ab = s.weiter
  } while (ab)
  for (const [name, zeilen] of daten) {
    const json = `[\n${zeilen.join(',\n')}\n]`
    zip.file(`daten/${name}.json`, json)
    manifest.tabellen.push({ name, datensaetze: zeilen.length, bytes: json.length, sha256: await sha256(json) })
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
    aussen.file('sicherung.wbak', await verschluesseln(bytes, await geheimschluessel(passwort)))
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

/** Alle Tabellen seitenweise als Text holen, auch die für die App gesperrten (nur Chef-Konten, Migration 076) */
export const seiteMitSupabase = (supabase) => async (ab) => {
  const { data, error } = await supabase.rpc('sicherung_seite', { p_ab: ab })
  if (error) throw new Error(error.code === 'PGRST202' ? 'Bitte zuerst Migration 076 einspielen.' : error.message)
  return data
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
