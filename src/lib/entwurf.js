/**
 * Angefangene Check-ins auf dem Gerät. Handys werfen eine Seite im Hintergrund manchmal weg, zum Beispiel beim Fotografieren;
 * ohne Entwurf wären alle Kreuze und Fotos verloren. Nur für dasselbe Konto sichtbar, nach 24 Stunden und beim Abmelden gelöscht.
 */
import { aktuellerScope } from './offline.js'

export const HALTBAR = 24 * 3600000
export const gueltig = (e, owner, jetzt = Date.now()) => !!owner && e?.owner === owner && jetzt - e.zeit < HALTBAR && jetzt >= e.zeit - 60000

function db() {
  return new Promise((ok, fehler) => {
    const r = indexedDB.open('werkstatt-entwurf', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('entwurf', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => fehler(r.error)
  })
}
// Der Reihe nach, damit ein spätes Speichern keinen gelöschten Entwurf zurückholt
let kette = Promise.resolve()
const tx = (modus, fn) => (kette = kette.catch(() => {}).then(async () => {
  const d = await db()
  try {
    return await new Promise((ok, fehler) => {
      const t = d.transaction('entwurf', modus)
      const r = fn(t.objectStore('entwurf'))
      t.oncomplete = () => ok(r?.result)
      t.onabort = t.onerror = () => fehler(t.error)
    })
  } finally { d.close() }
}))

const erledigt = new Set()
export async function entwurfSpeichern(id, daten) {
  const owner = aktuellerScope()
  if (owner && !erledigt.has(id)) await tx('readwrite', (s) => { if (!erledigt.has(id)) s.put({ id, owner, zeit: Date.now(), daten }) })
}
export async function entwurfLoeschen(id) { erledigt.add(id); await tx('readwrite', (s) => s.delete(id)) }
/** Eigene Entwürfe, neueste zuerst. Abgelaufene werden dabei gelöscht. */
export async function entwuerfe() {
  const owner = aktuellerScope()
  const alle = await tx('readonly', (s) => s.getAll())
  const alt = alle.filter((e) => !gueltig(e, e.owner))
  if (alt.length) await tx('readwrite', (s) => { for (const e of alt) s.delete(e.id) })
  return alle.filter((e) => gueltig(e, owner)).sort((a, b) => b.zeit - a.zeit)
}
export async function entwuerfeLeeren(owner = aktuellerScope()) {
  if (!owner || typeof indexedDB === 'undefined') return
  const alle = await tx('readonly', (s) => s.getAll())
  await tx('readwrite', (s) => { for (const e of alle) if (e.owner === owner) { erledigt.add(e.id); s.delete(e.id) } })
}
