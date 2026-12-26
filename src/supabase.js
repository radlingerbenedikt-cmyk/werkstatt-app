import { offlineScope, setOfflineScope } from './lib/offline'
import { mitSeiten } from './lib/seiten'
import { mitTreffer } from './lib/treffer'
import { mitBestaetigung } from './lib/anmeldung'
import { gespeichertMelden, schreibt } from './lib/fenster'
import { linkErgebnis } from './lib/passwort'
import { createClient } from '@supabase/supabase-js'

/** Demo-Modus: Datenbank läuft im Browser (siehe src/demo) */
export const demoMode = import.meta.env.VITE_DEMO === '1'

export const url = demoMode ? 'https://demo.local' : import.meta.env.VITE_SUPABASE_URL
const key = demoMode ? 'demo' : import.meta.env.VITE_SUPABASE_ANON_KEY
export const anonKey = key

// Lokale Tests: fester Token statt Login. Demo: kein Login.
export const devJwt = demoMode ? 'demo' : import.meta.env.VITE_DEV_JWT

if (devJwt) setOfflineScope(offlineScope(url, demoMode ? 'demo' : 'dev'))

// Rückkehr aus der „Passwort vergessen“-Mail. Vor createClient lesen: Danach ist der Hash schon verarbeitet und gelöscht
const MARKE = 'werkstatt-passwort-neu'
export const rueckkehr = (() => {
  if (devJwt || typeof window === 'undefined') return null
  const r = linkErgebnis(window.location.hash)
  try { if (r === 'neu') sessionStorage.setItem(MARKE, '1'); return r || (sessionStorage.getItem(MARKE) ? 'neu' : null) } catch { return r }
})()
export const rueckkehrFertig = () => { try { sessionStorage.removeItem(MARKE) } catch { /* Speicher gesperrt */ } }

let demoFetch
if (demoMode) demoFetch = (...a) => import('./demo/pgrest.js').then((m) => m.demoFetch(...a))

// Offline testen: window.__werkstattOffline = true lässt jede Anfrage wie ohne Netz scheitern
const netz = (basis) => (...a) => {
  if (typeof window !== 'undefined' && window.__werkstattOffline) return Promise.reject(new TypeError('Failed to fetch'))
  const r = basis(...a)
  if (schreibt(a[0]?.url || a[0], a[1]?.method || a[0]?.method)) r.then((x) => x.ok && gespeichertMelden(), () => {})   // zweites Fenster lädt nach
  return r
}
const basisFetch = demoFetch || ((...a) => fetch(...a))

export const supabase = createClient(
  url,
  key,
  devJwt
    ? {
        global: { headers: { Authorization: `Bearer ${devJwt}` }, fetch: mitSeiten(mitTreffer(netz(basisFetch))) },
        auth: { persistSession: false, autoRefreshToken: false },
      }
    : { global: { fetch: mitSeiten(mitTreffer(mitBestaetigung(netz(basisFetch), async () => (await supabase.auth.getSession()).data.session?.access_token))) } },
)

/** Führt eine Supabase-Abfrage aus und wirft bei Fehler eine lesbare Meldung. */
export async function q(query) {
  const { data, error } = await query
  if (error) throw new Error(error.message)
  return data
}

/** Aufruf einer Datenbankfunktion */
export const rpc = async (name, args) => {
  const r = await q(supabase.rpc(name, args))
  if (/^zeit_/.test(name) && typeof window !== 'undefined') window.dispatchEvent(new Event('werkstatt-stempel'))   // Anzeige „eingestempelt“ sofort nachziehen
  return r
}
