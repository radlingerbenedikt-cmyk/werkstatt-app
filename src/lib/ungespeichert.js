// Angefangene Eingaben einer Seite: bleiben beim Seitenwechsel im Arbeitsspeicher, bis sie gespeichert oder verworfen sind.
// Nur für dieses Konto, nur bis die App geschlossen oder abgemeldet wird. Es landet nichts auf dem Gerät.
import { aktuellerScope } from './offline.js'

const lager = new Map()
const schluessel = (name) => `${aktuellerScope() || ''}|${name}`
const text = (v) => (v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))

/** Geänderte Felder: { feld: { neu, alt } } */
export function unterschiede(f, basis) {
  const u = {}
  for (const k of new Set([...Object.keys(f), ...Object.keys(basis)])) if (text(f[k]) !== text(basis[k])) u[k] = { neu: f[k], alt: basis[k] }
  return u
}
export function merken(name, u) { if (Object.keys(u).length) lager.set(schluessel(name), u); else lager.delete(schluessel(name)) }
export const gemerkt = (name) => lager.get(schluessel(name)) || {}
export const alleVergessen = () => lager.clear()

/** Frischen Datensatz mit den angefangenen Eingaben belegen.
 *  alt behält bei diesen Feldern den Wert von damals: Hat ihn inzwischen jemand geändert, fragt das Speichern nach. */
export function auflegen(datensatz, u) {
  const f = { ...datensatz }, alt = { ...datensatz }
  for (const [k, v] of Object.entries(u)) {
    if (text(v.neu) === text(datensatz[k])) continue   // inzwischen gespeichert
    f[k] = v.neu; alt[k] = v.alt
  }
  return { f, alt }
}
