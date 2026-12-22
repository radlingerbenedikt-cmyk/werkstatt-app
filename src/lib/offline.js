/**
 * Offline-Modus für die Halle:
 *  - Warteschlange (IndexedDB) für Änderungen ohne Netz → werden automatisch nachgesendet
 *  - Zwischenspeicher (localStorage) für zuletzt geladene Daten
 */
const DB = 'werkstatt-offline'
let scope = null
export function offlineScope(project, user) {
  return typeof project === 'string' && project && typeof user === 'string' && user ? JSON.stringify([project,user]) : null
}
export function scopedJobs(rows, owner) { return owner ? rows.filter(j => j.owner === owner) : [] }
export const aktuellerScope = () => scope
export function setOfflineScope(owner) {
  if (scope === owner) return
  scope = owner; anzahl = null; wartestatus = null; blockiert = false
  void melde()
}
function requireScope() { if (!scope) throw new Error('Keine aktive Offline-Sitzung'); return scope }
function cacheKey(owner, key) { return 'wc:v2:' + JSON.stringify([owner,key]) }

const handler = Object.create(null)
const hoerer = new Set()
let laeuft = false
let anzahl = null
let blockiert = false
let speicherfehler = false
let wartestatus = null

export function queueStatus(liste, jetzt = Date.now()) {
  const first = liste[0]
  return { anzahl: liste.length, blockiert: liste.some(j => j.versuche >= 5),
    aeltesteMinuten: first && Number.isFinite(first.erstellt) ? Math.max(0, Math.floor((jetzt-first.erstellt)/60000)) : null,
    ersterTyp: first?.typ || null,
    // was genau festhängt: nur ein endgültig abgelehnter Vorgang lässt sich verwerfen
    haengt: first && first.versuche >= 5 ? { id: first.id, was: String(first.beschreibung || 'Änderung'), grund: String(first.fehler || '') } : null }
}

export const simuliert = () => typeof window !== 'undefined' && !!window.__werkstattOffline
export function setSimuliert(an) {
  window.__werkstattOffline = !!an
  // nur für diesen Tab/diese Sitzung – nach dem Schließen ist der Test automatisch aus
  try { sessionStorage.setItem('werkstatt-offline-sim', an ? '1' : ''); localStorage.removeItem('werkstatt-offline-sim') } catch { /* egal */ }
  melde()
  if (!an) abarbeiten()
}
export const istOffline = () => simuliert() || (typeof navigator !== 'undefined' && navigator.onLine === false)
export const istOfflineFehler = (e) => istOffline() || /Failed to fetch|NetworkError|Load failed|fetch failed|Network request failed|ERR_INTERNET/i.test(e?.message || String(e || ''))

function db() {
  return new Promise((ok, fehler) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('jobs', { keyPath: 'id', autoIncrement: true })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fehler(r.error)
  })
}
async function tx(modus, fn) {
  const d = await db()
  return new Promise((ok, fehler) => {
    const t = d.transaction('jobs', modus)
    const res = fn(t.objectStore('jobs'))
    t.oncomplete = () => { d.close(); ok(res?.result) }
    t.onabort = () => { d.close(); fehler(t.error || new Error("Lokale Speicherung abgebrochen")) }
    t.onerror = () => fehler(t.error)
  })
}
export const jobs = async (owner = scope) => scopedJobs(await tx('readonly', (s) => s.getAll()), owner)
const entfernen = (id) => tx('readwrite', (s) => s.delete(id))
const aktualisieren = (job) => tx('readwrite', (s) => s.put(job))

export function registriere(typ, fn) { handler[typ] = fn }
export function abonnieren(fn) { hoerer.add(fn); fn(stand()); return () => hoerer.delete(fn) }
const stand = () => ({ offline: istOffline(), simuliert: simuliert(), anzahl, laeuft, blockiert, speicherfehler, wartestatus })
async function melde() {
  try { const owner = scope; const liste = await jobs(owner); if (owner !== scope) return; wartestatus = queueStatus(liste); anzahl = wartestatus.anzahl; blockiert = wartestatus.blockiert; speicherfehler = false } catch { speicherfehler = true }
  hoerer.forEach((f) => f(stand()))
}

export async function einreihen(typ, daten, beschreibung) {
  if (typeof handler[typ] !== 'function') throw new Error('Offline-Aktion nicht registriert')
  const owner = requireScope()
  await tx('readwrite', (s) => s.add({ owner, typ, daten, beschreibung, erstellt: Date.now(), versuche: 0 }))
  await melde()
}

/** Ausführen – bei fehlendem Netz in die Warteschlange. Ergebnis: { ok, offline, wert } */
export async function versuche(typ, daten, beschreibung) {
  if (typeof handler[typ] !== 'function') throw new Error('Offline-Aktion nicht registriert')
  const owner = requireScope()
  // Bereits wartende Änderungen dürfen nicht durch neue Online-Aktionen überholt werden.
  if (!istOffline() && (await jobs()).length === 0 && !laeuft) {
    if (scope !== owner) throw new Error('Sitzung gewechselt')
    try { return { ok: true, wert: await handler[typ](daten) } } catch (e) { if (!istOfflineFehler(e)) throw e }
  }
  if (scope !== owner) throw new Error('Sitzung gewechselt')
  await einreihen(typ, daten, beschreibung)
  if (!istOffline()) void abarbeiten()
  return { offline: true }
}

/** FIFO: Fehler bleiben erhalten; nach fünf Versuchen nur manuell erneut senden. */
export async function synchronisiereJobs({ liste, senden, entfernen, aktualisieren, offline, manuell = false }) {
  for (const job of liste) {
    if (offline() || (!manuell && job.versuche >= 5)) break
    try { await senden(job) } catch (e) {
      if (!istOfflineFehler(e)) await aktualisieren({ ...job, versuche: (job.versuche || 0) + 1, fehler: e?.message || String(e) })
      break // nachfolgende Änderungen können vom ersten Job abhängen
    }
    await entfernen(job.id)
  }
}
/**
 * Einen endgültig abgelehnten Vorgang entfernen, damit die folgenden weiterlaufen (z. B. der Auftrag wurde inzwischen abgerechnet).
 * Nur der vorderste, nur nach fünf Versuchen, nur aus dem eigenen Konto. true = entfernt
 */
export async function verwerfen(id) {
  if (laeuft) return false
  const erster = (await jobs(requireScope()))[0]
  if (!erster || erster.id !== id || !(erster.versuche >= 5)) return false
  await entfernen(id)
  await melde()
  void abarbeiten()
  return true
}
export async function abarbeiten(manuell = false) {
  if (laeuft || istOffline() || !scope) return
  const owner = scope
  laeuft = true
  await melde()
  const ausfuehren = async () => synchronisiereJobs({ liste: await jobs(owner), senden: job => { if (scope !== owner) throw new Error('Sitzung gewechselt'); return handler[job.typ](job.daten) }, entfernen, aktualisieren, offline: () => scope !== owner || istOffline(), manuell })
  try {
    if (typeof navigator !== 'undefined' && navigator.locks) await navigator.locks.request(DB, { ifAvailable: true }, lock => lock ? ausfuehren() : undefined)
    else await ausfuehren()
  } catch { speicherfehler = true }
  finally { laeuft = false; await melde() }
}

/* ---------- Zwischenspeicher für Anzeigedaten ---------- */
export function cacheSchreiben(schluessel, daten, owner = scope) {
  if (!owner || owner !== scope) return
  try { localStorage.setItem(cacheKey(owner, schluessel), JSON.stringify({ t: Date.now(), daten })) } catch { /* voll – egal */ }
}
/** Gemerkte Kundendaten gelten höchstens eine Woche: ein vergessenes oder verlorenes Gerät behält sie nicht auf Dauer */
export const CACHE_TAGE = 7
const abgelaufen = (t, jetzt = Date.now()) => !(Number.isFinite(t) && t <= jetzt + 86400000 && jetzt - t < CACHE_TAGE * 86400000)
export function cacheLesen(schluessel, owner = scope) {
  if (!owner || owner !== scope) return null
  try { const c = JSON.parse(localStorage.getItem(cacheKey(owner, schluessel)) || 'null'); return c && !abgelaufen(c.t) ? c : null } catch { return null }
}
/** Beim Start der App, auch ohne Anmeldung: Abgelaufenes aller Konten auf diesem Gerät löschen */
export function cacheAblaufen(speicher = typeof localStorage !== 'undefined' ? localStorage : null, jetzt = Date.now()) {
  if (!speicher) return 0
  const weg = []
  for (let i = 0; i < speicher.length; i++) {
    const k = speicher.key(i)
    if (!k?.startsWith('wc:')) continue
    let t = NaN
    try { t = JSON.parse(speicher.getItem(k)).t } catch { /* unlesbar: weg damit */ }
    if (abgelaufen(t, jetzt)) weg.push(k)
  }
  for (const k of weg) speicher.removeItem(k)
  return weg.length
}
/**
 * Beim Abmelden: zwischengespeicherte Anzeigedaten dieses Benutzers vom Gerät löschen
 * (geteiltes Tablet in der Werkstatt). Die Warteschlange mit noch nicht gesendeten
 * Änderungen bleibt erhalten, sonst gingen Daten verloren.
 * @returns {number} Anzahl gelöschter Einträge
 */
export function cacheLeeren(owner = scope, speicher = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!owner || !speicher) return 0
  const praefix = 'wc:v2:' + JSON.stringify([owner]).slice(0, -1) + ','
  const weg = []
  for (let i = 0; i < speicher.length; i++) { const k = speicher.key(i); if (k && k.startsWith(praefix)) weg.push(k) }
  for (const k of weg) { try { speicher.removeItem(k) } catch { /* egal */ } }
  return weg.length
}

/** Laden mit Rückfall auf den letzten Stand */
export async function mitCache(schluessel, laden) {
  const owner = scope
  if (istOffline()) {                          // kein Netz: sofort den letzten Stand zeigen statt zu warten
    const c = cacheLesen(schluessel)
    if (c) return { ...c.daten, _offlineStand: c.t }
  }
  try {
    const d = await laden()
    if (scope !== owner) throw new Error('Sitzung gewechselt')
    cacheSchreiben(schluessel, d, owner)
    return d
  } catch (e) {
    const c = istOfflineFehler(e) && cacheLesen(schluessel, owner)
    if (c) return { ...c.daten, _offlineStand: c.t }
    throw istOfflineFehler(e) ? new Error('Keine Verbindung – und noch nichts zwischengespeichert.') : e
  }
}

if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem('werkstatt-offline-sim')   // früher dauerhaft gespeichert – das konnte die App aussperren
    if (sessionStorage.getItem('werkstatt-offline-sim')) window.__werkstattOffline = true
    cacheAblaufen()
  } catch { /* egal */ }
  window.addEventListener('online', () => { melde(); abarbeiten() })
  window.addEventListener('offline', melde)
  setInterval(() => { if (anzahl) abarbeiten() }, 30000)
  setTimeout(() => { melde(); abarbeiten() }, 1500)
}
