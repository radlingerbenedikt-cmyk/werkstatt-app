// Endkontrolle vor „Fertig“ (Migration 116). Reine Logik, testbar.
export const PUNKTE = ['Radschrauben mit Drehmoment angezogen', 'Probefahrt gemacht', 'Serviceanzeige zurückgestellt', 'Fehlerspeicher geprüft']

/** Text aus den Einstellungen → Liste: eine Zeile je Punkt, ohne Leere und Doppelte */
export const punkteLesen = (text) => [...new Set(String(text ?? '').split('\n').map((z) => z.trim().slice(0, 95)).filter(Boolean))].slice(0, 20)
/** Welche Punkte sind vor „Fertig“ zu prüfen? Ohne Auto, ohne Liste oder ohne Migration: keine */
export const zuPruefen = (firma, auftrag) => ((auftrag?.fahrzeug_id || auftrag?.fahrzeug) && Array.isArray(firma?.endkontrolle) ? punkteLesen(firma.endkontrolle.join('\n')) : [])

/** Vor „Fertig“ fragen. undefined = nichts zu prüfen, null = abgebrochen, sonst der Wert für auftrag.endkontrolle */
export async function pruefen(dialog, firma, auftrag) {
  const l = zuPruefen(firma, auftrag)
  if (!l.length) return undefined
  const punkte = await dialog.kontrolle(l)
  return punkte ? { punkte, am: new Date().toISOString() } : null
}
/** „Probefahrt gemacht ✓, Fehlerspeicher geprüft: entfällt“ */
export const kontrolleText = (k) => (k?.punkte || []).map((p) => (p.stand === 'ok' ? `${p.text} ✓` : `${p.text}: entfällt`)).join(', ')
