// Dialoge mit der Tastatur: Fokus springt hinein, bleibt mit Tab drin und kehrt beim Schließen zurück
import { useEffect, useRef } from 'react'

const ZIELE = 'a[href], button, input, select, textarea, summary, [tabindex]'
const erreichbar = (el) => !el.disabled && el.tabIndex >= 0 && el.type !== 'hidden' && el.getClientRects().length > 0
const kreis = (box) => [...box.querySelectorAll(ZIELE)].filter(erreichbar)
/** Am Handy würde ein Eingabefeld beim Zurückkehren die Bildschirmtastatur aufklappen */
const klapptTastaturAuf = (el) => el.matches('input, textarea') && window.matchMedia?.('(pointer: coarse)').matches

const herkunft = new WeakMap()   // Dialog → Element, von dem aus er geöffnet wurde
const offen = []                 // zuletzt geöffneter Dialog steht hinten
const offenGewesen = new Set()
let zuletzt = null
if (typeof document !== 'undefined') document.addEventListener('focusin', (e) => { zuletzt = e.target })

/** Ein Dialog kann den vorigen ablösen: dann gilt dessen Ausgangspunkt */
function ausgang(el) {
  for (let i = 0; el && !el.isConnected && i < 5; i++) {
    const box = [...offenGewesen].find((b) => b.contains(el))
    el = box ? herkunft.get(box) : null
  }
  return el?.isConnected ? el : null
}
function zurueck(ziel, versuch = 0) {
  const el = ausgang(ziel), jetzt = document.activeElement
  if (!el || (jetzt && jetzt !== document.body)) return            // inzwischen ist etwas anderes dran
  if (el.disabled) { if (versuch < 30) setTimeout(() => zurueck(ziel, versuch + 1), 100); return }   // Knopf wartet noch aufs Speichern
  if (!klapptTastaturAuf(el)) el.focus({ preventScroll: true })
}

/** box: ref auf den Dialog (braucht tabIndex -1), an: ob er gerade offen ist */
export function useFokus(box, an = true) {
  const vorher = useRef(null), war = useRef(false)
  // Schon beim Zeichnen merken: autoFocus im Dialog greift, bevor Effekte laufen
  if (an && !war.current) {
    const a = document.activeElement
    vorher.current = a && a !== document.body ? a : zuletzt?.disabled ? zuletzt : null
  }
  war.current = an
  useEffect(() => {
    const b = box.current
    if (!an || !b) return
    const ziel = vorher.current
    herkunft.set(b, ziel); offen.push(b); offenGewesen.add(b)
    if (!b.contains(document.activeElement)) b.focus({ preventScroll: true })
    let letztes = null
    const merken = (e) => { letztes = e.target }
    const tab = (e) => {
      if (e.key !== 'Tab' || e.defaultPrevented || offen.at(-1) !== b) return
      const l = kreis(b), a = document.activeElement
      if (!l.length) { e.preventDefault(); return }
      const i = l.indexOf(a), rand = e.shiftKey ? 0 : l.length - 1
      if (i >= 0 && i !== rand) return                              // mittendrin macht es der Browser
      if (i < 0 && a !== b && b.contains(a)) return
      e.preventDefault()
      const von = i >= 0 ? i : l.indexOf(letztes), n = l.length
      l[von < 0 ? (e.shiftKey ? n - 1 : 0) : (von + (e.shiftKey ? n - 1 : 1)) % n].focus()
    }
    b.addEventListener('focusin', merken)
    window.addEventListener('keydown', tab)
    return () => {
      b.removeEventListener('focusin', merken)
      window.removeEventListener('keydown', tab)
      offen.splice(offen.indexOf(b), 1)
      setTimeout(() => { zurueck(ziel); setTimeout(() => offenGewesen.delete(b), 5000) }, 0)
    }
  }, [an]) // eslint-disable-line react-hooks/exhaustive-deps
}
