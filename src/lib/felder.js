// Felder, die beim Verlassen speichern
export const offeneFelder = new Set()   // gerade abweichend vom gespeicherten Stand

/**
 * Zurück-Taste: Die Seite verschwindet, ohne dass das Feld verlassen wird, und das Getippte wäre weg.
 * Deshalb vor dem Wechsel verlassen. Muss vor dem Router angemeldet sein (main.jsx).
 */
export function felderSichern(w = window) {
  w.addEventListener('popstate', () => { const a = w.document.activeElement; if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) a.blur() }, true)
  w.addEventListener('beforeunload', (e) => { if (offeneFelder.size) { e.preventDefault(); e.returnValue = '' } })
}
