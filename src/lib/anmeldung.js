/**
 * Bestätigung vor heiklen Aktionen (Migration 069). Die Datenbank lehnt sie mit dem Hinweis
 * ANMELDUNG_ERNEUERN ab, wenn die letzte Passwort- oder Code-Eingabe zu lange her ist.
 * Hier wird dann nachgefragt und dieselbe Anfrage mit der frischen Anmeldung wiederholt.
 */
let fragen = null, laeuft = null

/** Der Dialog meldet sich hier an; zurück kommt die Funktion zum Abmelden */
export function bestaetigungAnmelden(f) { fragen = f; return () => { if (fragen === f) fragen = null } }

/** Mehrere Anfragen gleichzeitig teilen sich eine Rückfrage */
export const bestaetigen = (grund) => {
  if (!fragen) return Promise.resolve(false)
  laeuft ||= Promise.resolve(fragen(grund)).finally(() => { laeuft = null })
  return laeuft
}

/** Die abgelehnte Anfrage wurde in der Datenbank ganz zurückgenommen, die Wiederholung kann nichts doppelt ausführen */
export const mitBestaetigung = (basis, token) => async (ziel, opt) => {
  const antwort = await basis(ziel, opt)
  if (antwort.status !== 403) return antwort
  const fehler = await antwort.clone().json().catch(() => null)
  if (fehler?.hint !== 'ANMELDUNG_ERNEUERN' || !(await bestaetigen())) return antwort
  const headers = new Headers(opt?.headers)
  headers.set('Authorization', `Bearer ${await token()}`)
  return basis(ziel, { ...opt, headers })
}

/** Kennung der Anmeldung aus dem Token */
export function sitzungsId(jwt) {
  try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).session_id || null } catch { return null }
}
