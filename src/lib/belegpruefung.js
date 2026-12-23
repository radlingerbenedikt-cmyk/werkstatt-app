import { zahlOder } from './zahl.js'
// KI-Ausgaben sind unbestätigte Vorschläge, keine Buchungsdaten.
export function belegZahl(v) {
  if (typeof v !== 'number' && typeof v !== 'string') return null
  const n = zahlOder(v)
  return n !== null && n >= 0 ? n : null
}
export function pruefeBelegZeilen(zeilen) {
  const aktiv = (zeilen || []).filter(z => z.uebernehmen)
  const fehler = aktiv.filter(z => belegZahl(z.menge) === null || belegZahl(z.menge) <= 0 || belegZahl(z.ek_netto) === null || !String(z.bezeichnung || '').trim())
  return { gueltig: aktiv.length > 0 && !fehler.length, fehler: fehler.length, netto: aktiv.reduce((s,z) => s + Math.round((belegZahl(z.menge) ?? 0)*(belegZahl(z.ek_netto) ?? 0)*100),0)/100 }
}
