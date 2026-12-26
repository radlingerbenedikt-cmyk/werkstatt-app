/**
 * Namen im Team (Migration 104). Gespeichert wird überall die Anmelde-E-Mail, gezeigt wird der Name dazu.
 * Ohne Eintrag entsteht der Name aus der E-Mail: „max.huber@…“ → „Max Huber“.
 */
let stand = { ich: '', team: [], namen: {}, leute: [] }
const hoerer = new Set()
export function teamMerken(t) {
  stand = { ich: t?.ich || '', team: t?.team || [], namen: t?.namen || {}, leute: t?.leute || [] }
  hoerer.forEach((f) => f())
}
export const teamStand = () => stand
export const teamHoeren = (f) => { hoerer.add(f); return () => hoerer.delete(f) }

const DIENST = /^(postgres|demo|authenticated|anon|authenticator)$/
const gross = (w) => w[0].toUpperCase() + w.slice(1)
export function autorName(a, namen = stand.namen) {
  if (!a || DIENST.test(a)) return 'Du'
  const n = Object.hasOwn(namen, a.toLowerCase()) && namen[a.toLowerCase()]
  return n || (a.includes('@') ? a.split('@')[0].split(/[._]/).filter(Boolean).map(gross).join(' ') || a : a)
}
/** Für Felder wie „zuständig“: leer bleibt leer, freie Namen bleiben, wie sie sind */
export const teamText = (wert, namen) => (wert?.includes('@') ? autorName(wert, namen) : wert || '')
/** Zurück zur E-Mail, wenn der Name eindeutig zu einem Konto gehört. Sonst freier Text */
export function teamWert(text, { team, namen } = stand) {
  const t = (text || '').trim(), l = t.toLowerCase()
  if (!t) return ''
  const treffer = team.filter((m) => m.toLowerCase() === l || autorName(m, namen).toLowerCase() === l)
  return treffer.length === 1 ? treffer[0] : t
}
/** Konten und Mitarbeiter ohne eigene Anmeldung (108) */
export const teamAuswahl = ({ team, namen, leute = [] } = stand) => [...new Set([...team.map((m) => autorName(m, namen)), ...leute.filter((x) => !x.email).map((x) => x.name)])].sort((a, b) => a.localeCompare(b, 'de'))
/** Wer hat hier seinen festen Platz? */
export const amPlatz = (id, { leute = [], namen } = stand) => leute.filter((x) => x.platz === id).map((x) => (x.email ? autorName(x.email, namen) : x.name)).join(', ')
