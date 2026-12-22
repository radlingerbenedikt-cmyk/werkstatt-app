import { datumZeit } from './format.js'

const TAG = 86400000

/**
 * Stimmt etwas mit der Nachtsicherung nicht? Klartext oder null. stand: Datenbankfunktion sicherung_stand
 * Nie eingerichtet ist keine Störung. Wer die Kopie außer Haus abschaltet, wird einen Monat lang darauf hingewiesen.
 */
export function nachtProblem(stand, jetzt = Date.now()) {
  if (!stand?.seit) return null
  const alter = (am) => (jetzt - new Date(am)) / TAG
  const seit = (am) => (am ? `zuletzt ${datumZeit(am)}` : 'noch nie fertig geworden')
  if (alter(stand.nacht_am || stand.seit) > 2) return `Die Nachtsicherung läuft nicht: ${seit(stand.nacht_am)}.`
  const aussen = stand.extern_am || stand.extern_seit
  return aussen && alter(aussen) > 2 && (stand.soll_extern || alter(aussen) < 30) ? `Die Kopie außer Haus fehlt: ${seit(stand.extern_am)}.` : null
}

/** Zeilen für den Kasten „Datensicherung“ in den Einstellungen */
export function nachtZeilen(stand) {
  const zuletzt = (am) => (am ? `zuletzt ${datumZeit(am)}` : 'läuft gerade zum ersten Mal')
  const offen = stand?.offen ? ` · ${stand.offen.toLocaleString('de-DE')} von ${stand.anlagen.toLocaleString('de-DE')} Fotos und Belegen fehlen noch` : ''
  return [
    ['Jede Nacht', stand?.seit ? zuletzt(stand.nacht_am) + (stand.soll_extern ? '' : offen) : 'nicht eingerichtet'],
    ['Außer Haus', stand?.soll_extern ? zuletzt(stand.extern_am) + offen : 'nicht eingerichtet. Geht das Supabase-Konto verloren, sind auch alle Nachtsicherungen weg.'],
  ]
}
