// Zweimal schnell getippt zählt einmal: Solange ein Knopf noch arbeitet, und kurz danach, löst er nichts Zweites aus.
// Ausgenommen sind Knöpfe in [data-mehrfach], bei denen jedes Antippen zählen soll.
const KURZ = 600   // so lange braucht die Liste ungefähr, um den neuen Stand zu zeigen
const laufend = new WeakMap()   // Knopf → { ereignis, seit, fertig }

/** null = kein Knopf beteiligt, false = Doppeltippen, sonst Funktion zum Freigeben. erfolg false: gleich wieder frei */
export function tippSperre(ereignis, jetzt = Date.now()) {
  if (!ereignis || !['click', 'submit'].includes(ereignis.type) || !ereignis.target?.closest) return null
  const el = ereignis.type === 'submit' ? ereignis.target : ereignis.target.closest('button, a, [role="button"]')
  if (!el || el.closest('[data-mehrfach]')) return null
  const vor = laufend.get(el)
  if (vor?.ereignis === ereignis) return null                                   // eine Aktion ruft eine andere auf: derselbe Tipp
  if (vor && (!vor.fertig || jetzt - vor.seit < KURZ)) return false
  const s = { ereignis, seit: jetzt, fertig: false }
  laufend.set(el, s)
  return (erfolg) => { if (erfolg) s.fertig = true; else if (laufend.get(el) === s) laufend.delete(el) }
}
