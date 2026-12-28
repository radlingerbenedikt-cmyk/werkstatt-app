// Schlüsselfach: Welcher Schlüssel hängt wo? Reine Logik, testbar.
const norm = (f) => String(f ?? '').toLowerCase().replace(/^\s*(fach|haken|nr\.?)\s*/, '').replace(/\s+/g, '').replace(/^0+(?=\d)/, '')

/** Aufträge, deren Schlüssel schon in diesem Fach liegt. ohne = der eigene Auftrag */
export const imFach = (auftraege, fach, ohne) => (norm(fach) ? auftraege.filter((a) => a.id !== ohne && norm(a.schluessel_fach) === norm(fach)) : [])
/** Kleinste freie Nummer */
export function freiesFach(auftraege) {
  const belegt = new Set(auftraege.map((a) => norm(a.schluessel_fach)))
  let n = 1
  while (belegt.has(String(n))) n++
  return String(n)
}
/** Belegte Fächer der Reihe nach: 2 kommt vor 10. doppelt = zwei Schlüssel im selben Fach */
export const schluesselbrett = (auftraege) => auftraege.filter((a) => norm(a.schluessel_fach))
  .sort((a, b) => norm(a.schluessel_fach).localeCompare(norm(b.schluessel_fach), 'de', { numeric: true }))
  .map((a) => ({ ...a, doppelt: imFach(auftraege, a.schluessel_fach, a.id).length > 0 }))
