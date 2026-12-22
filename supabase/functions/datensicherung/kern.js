/**
 * Datensicherung – gemeinsamer Kern für App (Browser) und Edge Function (Deno).
 * Ergebnis: ZIP mit einer JSON-Datei je Tabelle + manifest.json (Anzahl + SHA-256 je Datei).
 * Optional mit Passwort verschlüsselt (AES-256-GCM, Schlüssel per PBKDF2-SHA256).
 *
 * Verschlüsselt: die ZIP wird mit AES verschlüsselt („sicherung.wbak“:  "WBAK1\n" | salt (16) | iv (12) | Chiffretext)
 * und zusammen mit einer Erklärung wieder in eine normale ZIP gepackt – so lässt sie sich überall speichern.
 */
const MAGIC = new TextEncoder().encode('WBAK1\n')
const ITER = 310000

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
export async function sha256(daten) {
  const bytes = typeof daten === 'string' ? new TextEncoder().encode(daten) : daten
  return hex(await crypto.subtle.digest('SHA-256', bytes))
}

async function schluessel(passwort, salt) {
  const basis = await crypto.subtle.importKey('raw', new TextEncoder().encode(passwort), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, basis, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function verschluesseln(bytes, passwort) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await schluessel(passwort, salt), bytes))
  const out = new Uint8Array(MAGIC.length + 28 + ct.length)
  out.set(MAGIC, 0); out.set(salt, MAGIC.length); out.set(iv, MAGIC.length + 16); out.set(ct, MAGIC.length + 28)
  return out
}

export const istVerschluesselt = (bytes) => MAGIC.every((b, i) => bytes[i] === b)

export async function entschluesseln(bytes, passwort) {
  if (!istVerschluesselt(bytes)) return bytes
  if (!passwort) throw new Error('Die Sicherung ist verschlüsselt – bitte Passwort angeben.')
  const salt = bytes.slice(MAGIC.length, MAGIC.length + 16)
  const iv = bytes.slice(MAGIC.length + 16, MAGIC.length + 28)
  try {
    return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await schluessel(passwort, salt), bytes.slice(MAGIC.length + 28)))
  } catch {
    throw new Error('Passwort falsch oder Datei beschädigt.')
  }
}

const LIESMICH = `Datensicherung der Werkstatt-App
================================
daten/<tabelle>.json  – alle Datensätze der Tabelle als JSON
manifest.json         – Zeitpunkt, Firma, Anzahl und SHA-256 je Datei

Prüfen: In der App unter Einstellungen → Datensicherung → „Sicherung prüfen“.
Die Dateien sind normales JSON und lassen sich mit jedem Programm lesen.
Aufbewahren: an einem zweiten Ort (USB-Stick, Cloud, Steuerberater).
`

/**
 * tabellen: Liste der Tabellennamen; laden: async (tabelle) => Datensätze[];
 * JSZip: JSZip-Klasse (Browser: import, Deno: npm:jszip)
 * @param {{ tabellen: string[], laden: (t: string) => Promise<any[]>, JSZip: any, info?: Record<string, unknown>,
 *           passwort?: string | null, status?: (text: string) => void }} o
 */
export async function sicherungErstellen({ tabellen, laden, JSZip, info = {}, passwort = null, status = () => {} }) {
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
  return { ok: fehler.length === 0, fehler, manifest }
}

/** Alle Zeilen einer Tabelle seitenweise holen (supabase-js) */
export function ladenMitSupabase(supabase, seite = 1000) {
  return async (t) => {
    const alle = []
    for (let von = 0; ; von += seite) {
      const { data, error } = await supabase.from(t).select('*').range(von, von + seite - 1)
      if (error?.code === '42501') {   // für die App gesperrte Tabelle: eigener Weg nur für Chefs (Migration 069)
        const g = await supabase.rpc('sicherung_geschuetzt', { p_tabelle: t })
        if (g.error) throw new Error(`${t}: ${g.error.code === 'PGRST202' ? 'Bitte zuerst Migration 069 einspielen.' : g.error.message}`)
        return g.data
      }
      if (error) throw new Error(`${t}: ${error.message}`)
      alle.push(...data)
      if (data.length < seite) return alle
    }
  }
}
