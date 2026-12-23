/**
 * Unerwartete Fehler der App an den Chef melden (Migration 095). Personenbezogenes entfernt die Datenbank vor dem Speichern.
 * Meldungen, die der Benutzer ohnehin als Hinweis sieht, und Verbindungsabbrüche gehören nicht dazu.
 */
const UNWICHTIG = /Failed to fetch|NetworkError|Load failed|Network request failed|ERR_INTERNET|AbortError|aborted|ResizeObserver|dynamically imported module|Importing a module script|Script error/i
export const nachladeFehler = (e) => /dynamically imported module|Importing a module script|Failed to fetch|Load failed|error loading/i.test(String(e?.message || e))

const gesehen = new Set()
let senden = null
/** App meldet hier an, wohin geschickt wird (nur mit Anmeldung) */
export function fehlerSenden(fn) { senden = fn; return () => { if (senden === fn) senden = null } }
export const fehlerVergessen = () => gesehen.clear()

export function geraeteArt(ua = '') {
  const system = /iPhone|iPad/.exec(ua)?.[0] || (/Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : 'Gerät')
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser'
  return `${system}, ${browser}`
}
/** Seite ohne Suchbegriff und Kennung, dazu die Programmstelle */
export function fehlerOrt(e, hash = '') {
  const seite = (hash.replace(/^#/, '').split('?')[0] || '/').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/gi, ':id')
  const stelle = /([\w.-]+\.m?js)(?:\?[^:]*)?:(\d+):(\d+)/.exec(String(e?.stack || ''))
  return stelle ? `${seite} · ${stelle[1]}:${stelle[2]}:${stelle[3]}` : seite
}
/** Dauerte der Start zu lange, erfährt es der Chef wie einen App-Fehler. Nur grobe Stufen, damit gleiche Fälle zusammengezählt werden. */
export function startMelden(ms, o = {}) {
  const stufe = [60, 30, 15].find((s) => ms >= s * 1000 && ms < 600000)   // darüber war das Gerät im Schlaf
  return stufe ? fehlerMelden({ message: `Langsamer Start: über ${stufe} Sekunden bis zur ersten Seite` }, { ...o, hash: '#/' }) : false
}
export function fehlerMelden(e, { hash = globalThis.location?.hash, ua = globalThis.navigator?.userAgent, version } = {}) {
  const text = String(e?.message || e || '').slice(0, 1000)
  if (!senden || !text || UNWICHTIG.test(`${e?.name} ${text}`)) return false
  const ort = fehlerOrt(e, hash), k = ort + text
  if (gesehen.has(k) || gesehen.size >= 10) return false   // eine Endlosschleife soll nicht die Leitung verstopfen
  gesehen.add(k)
  Promise.resolve().then(() => senden({ p_ort: ort, p_text: text, p_version: version || null, p_geraet: geraeteArt(ua) })).catch(() => {})
  return true
}
