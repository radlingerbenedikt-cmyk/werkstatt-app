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

/** Vorgabetexte neuer Positionen: antippen und losschreiben, ohne vorher zu löschen */
const VORGABE = new Set(['Position', 'Arbeitszeit'])
export const ersetzbar = (el) => el?.tagName === 'INPUT' && !el.readOnly && !el.disabled && !!el.value
  && (['decimal', 'numeric'].includes(el.inputMode) || el.type === 'number' || (el.dataset.ersetzen != null && VORGABE.has(el.value)))
/**
 * Beim Hineinspringen ist die Zahl markiert: Der erste Tastendruck ersetzt sie. Ein zweiter Klick setzt wie gewohnt die Schreibmarke.
 * Die Maus setzt die Schreibmarke erst nach dem Fokus, deshalb beim Klick noch einmal markieren.
 */
export function zahlenMarkieren(d = document) {
  let frisch = null
  const alles = (el) => { try { el.select() } catch { /* Feldart ohne Markierung */ } }
  d.addEventListener('focusin', (e) => { frisch = ersetzbar(e.target) ? e.target : null; if (frisch) alles(frisch) })
  d.addEventListener('click', (e) => {
    const el = frisch; frisch = null
    if (el && e.target === el && d.activeElement === el && ersetzbar(el) && el.selectionStart === el.selectionEnd) alles(el)
  })
  d.addEventListener('input', () => { frisch = null })
}
