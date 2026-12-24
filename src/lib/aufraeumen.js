import { alleVergessen } from './ungespeichert.js'
import { cacheLeeren } from './offline.js'
import { entwuerfeLeeren } from './entwurf.js'

/**
 * Nach dem Abmelden bleibt nichts Persönliches im Browser: zwischengespeicherte Kundendaten, angefangene Check-ins, Assistent-Verlauf, Notizzettel.
 * Die Anordnung der Übersicht bleibt; mit z = 0 gilt nach der nächsten Anmeldung der Stand aus dem Konto.
 * Noch nicht übertragene Änderungen (Offline-Warteschlange) bleiben absichtlich erhalten.
 */
export function geraetAufraeumen(speicher = typeof localStorage === 'undefined' ? null : localStorage) {
  cacheLeeren()
  alleVergessen()
  entwuerfeLeeren().catch(() => {})
  if (!speicher) return
  try {
    speicher.removeItem('werkstatt-assistent')
    const keys = Array.from({ length: speicher.length }, (_, i) => speicher.key(i)).filter((k) => k?.startsWith('werkstatt.dashboard.v2:'))
    for (const k of keys) {
      try {
        const s = JSON.parse(speicher.getItem(k))
        for (const a of s.ansichten) for (const b of a.b) if ('t' in b) b.t = ''
        speicher.setItem(k, JSON.stringify({ ...s, z: 0 }))
      } catch { speicher.removeItem(k) }
    }
  } catch { /* Speicher gesperrt */ }
}
