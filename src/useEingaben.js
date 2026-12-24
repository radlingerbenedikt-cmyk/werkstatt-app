// Merkt, ob in einem Fenster etwas eingetippt wurde, das beim Schließen verloren ginge
import { useRef } from 'react'

const FREI = ['search', 'password', 'checkbox', 'radio', 'file', 'range', 'color', 'button', 'submit']
/** Suchfelder, Passwörter und Schalter zählen nicht */
export const zaehlt = (el) => /^(INPUT|TEXTAREA)$/.test(el.tagName) && !FREI.includes(el.type) && el.getAttribute('role') !== 'combobox' && !el.closest('[data-ohne-frage]')

/** box: ref auf das Fenster. → { onInputCapture, offen() } */
export function useEingaben(box) {
  const start = useRef(new Map())
  return {
    // Vor React: defaultValue trägt hier noch den Wert vor dem ersten Tastendruck
    onInputCapture: (e) => { if (zaehlt(e.target) && !start.current.has(e.target)) start.current.set(e.target, e.target.defaultValue) },
    // Wieder gelöscht, gesperrt (schon gespeichert) oder nicht mehr da: nichts zu verlieren
    offen: () => [...start.current].some(([el, vorher]) => box.current?.contains(el) && !el.disabled && !el.readOnly && el.value !== vorher && el.value.trim() !== ''),
  }
}
