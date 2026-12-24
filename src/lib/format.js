import { kmLesen, zahlLesen } from './zahl.js'
const WERKSTATT_ZONE = 'Europe/Berlin'
const berlinFmt = new Intl.DateTimeFormat('en-GB', { timeZone: WERKSTATT_ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const berlinTeile = d => Object.fromEntries(berlinFmt.formatToParts(d).map(({type, value}) => [type, value]))
const eurFmt = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const numFmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 })

export const eur = (n) => (n === null || n === undefined || n === '' ? '–' : eurFmt.format(Number(n)))
export const num = (n) => (n === null || n === undefined || n === '' ? '–' : numFmt.format(Number(n)))

export function datum(d) {
  if (!d) return '–'
  const x = typeof d === 'string' && d.length === 10 ? new Date(d + 'T12:00:00Z') : new Date(d)
  return x.toLocaleDateString('de-DE', { timeZone: WERKSTATT_ZONE })
}

export function datumZeit(d) {
  if (!d) return '–'
  return new Date(d).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short', timeZone: WERKSTATT_ZONE })
}

/** YYYY-MM-DD in lokaler Zeit */
export function isoDatum(d = new Date()) {
  const { year, month, day } = berlinTeile(d)
  return `${year}-${month}-${day}`
}

export function monatsName(iso) {
  const d = new Date(iso + (iso.length === 10 ? 'T00:00:00' : ''))
  return d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
}

/** Leere Strings → null, Zahlenfelder umwandeln */
export function clean(obj, zahlen = []) {
  const out = {}
  for (const [k, v] of Object.entries(obj)) {
    if (v === '' || v === undefined) out[k] = null
    else if (k === 'km_stand' && zahlen.includes(k)) out[k] = kmLesen(v)
    else if (zahlen.includes(k)) out[k] = zahlLesen(v)
    else out[k] = v
  }
  return out
}

/** Nur ausgewählte Felder übernehmen */
export function pick(obj, felder) {
  const out = {}
  for (const f of felder) if (f in obj) out[f] = obj[f]
  return out
}

let dlNs
async function artifactDownloads() {
  if (!window.claude?.use) return null
  if (dlNs === undefined) dlNs = await window.claude.use('downloads').catch(() => null)
  return dlNs
}

const SPEICHER_FEHLER = {
  host_unavailable: 'Diese Claude-App kann hier keine Dateien speichern. Bitte die Seite im Browser oder am Computer öffnen und dort speichern.',
  rate_limited: 'Es ist schon ein Speichern-Dialog offen – bitte kurz warten und nochmal tippen.',
  too_large: 'Die Datei ist zu groß zum Speichern an dieser Stelle.',
  extension_not_enabled: 'Dieses Dateiformat kann hier gerade nicht gespeichert werden.',
}

/**
 * Datei speichern – normal per Browser-Download, in einem Claude-Artefakt über dessen Download-Funktion.
 * Gibt true zurück, wenn gespeichert wurde, false wenn der Nutzer abgelehnt hat.
 */
export async function download(inhalt, dateiname, typ) {
  const blob = inhalt instanceof Blob ? inhalt : new Blob([inhalt], { type: typ })
  const ns = await artifactDownloads()
  if (ns) {
    try {
      await ns.save({ filename: dateiname, data: blob })
      return true
    } catch (e) {
      if (e?.code === 'declined') return false
      if (e?.code === 'rejected_extension') {
        try {
          await ns.save({ filename: dateiname + '.txt', data: blob })
          return true
        } catch (e2) {
          if (e2?.code === 'declined') return false
          throw e2
        }
      }
      if (SPEICHER_FEHLER[e?.code]) throw new Error(SPEICHER_FEHLER[e.code])
      // Speichern über Claude nicht verfügbar → normaler Browser-Download versuchen
      if (['unavailable', 'not_granted', 'capability_disabled', 'capability_removed'].includes(e?.code) || !e?.code) {
        dlNs = null
        return browserDownload(blob, dateiname)
      }
      throw new Error('Speichern nicht möglich: ' + (e?.message || e?.code || e))
    }
  }
  return browserDownload(blob, dateiname)
}

function browserDownload(blob, dateiname) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = dateiname
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
  return true
}

export async function sha256Hex(bytes) {
  const h = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Zeitpunkt → Berliner Ortszeit für datetime-local. */
export function lokalInput(ts) {
  if (!ts) return ''
  const { year, month, day, hour, minute } = berlinTeile(new Date(ts))
  return `${year}-${month}-${day}T${hour}:${minute}`
}
/** Berliner Ortszeit → ISO. Bei Zeitumstellung: frühere der doppelten Stunden;
 * nicht existierende Uhrzeiten um eine Stunde vorwärts (wie datetime-local üblich). */
export function ausLokal(v) {
  if (!v) return null
  const basis = Date.parse(v + 'Z')
  if (!Number.isFinite(basis)) throw new RangeError('Ungültiger Termin')
  const kandidaten = [basis - 7200000, basis - 3600000]
  const passend = kandidaten.find(t => lokalInput(t) === v.slice(0, 16))
  return new Date(passend ?? kandidaten[1]).toISOString()
}
/** Datum/Uhrzeit in freier Form, immer Werkstattzeit – egal, welche Uhrzone am Gerät eingestellt ist.
 * Reine Tage (YYYY-MM-DD) bleiben genau dieser Tag. */
export const zeitText = (d, form) => new Date(typeof d === 'string' && d.length === 10 ? d + 'T12:00:00Z' : d).toLocaleString('de-DE', { timeZone: WERKSTATT_ZONE, ...form })
export const uhr = ts => ts ? new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: WERKSTATT_ZONE }) : ''
