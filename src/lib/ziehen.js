import { useEffect, useRef, useState } from 'react'

/** Vor oder hinter dem Ziel einfügen? Bei schmalen Karten entscheidet links/rechts, bei breiten oben/unten. */
export function seite(r, x, y, breite) {
  return r.width < breite * 0.7 ? x > r.left + r.width / 2 : y > r.top + r.height / 2
}

/**
 * Ziehen mit Maus, Finger oder Stift. Ziele tragen data-ziel="…".
 * start(e, id, name) an onPointerDown; nach 6 Pixeln beginnt das Ziehen, vorher bleibt es ein Klick.
 */
export function useZiehen(ablegen) {
  const [zug, setZug] = useState(null)
  const fn = useRef(ablegen); fn.current = ablegen
  const auf = useRef(() => {})
  useEffect(() => () => auf.current(), [])
  const start = (e, id, name) => {
    if (e.button > 0) return
    auf.current()
    const x0 = e.clientX, y0 = e.clientY
    let an = false, x = x0, y = y0, ziel = null, takt = 0
    const suchen = () => {
      const unter = document.elementFromPoint(x, y), el = unter?.closest('[data-ziel]')
      // In den Lücken zwischen den Bausteinen bleibt das letzte Ziel stehen
      if (el || !unter?.closest('[data-ziel-bereich]')) ziel = el ? { id: el.dataset.ziel, nach: seite(el.getBoundingClientRect(), x, y, el.parentElement.clientWidth) } : null
      setZug({ id, name, x, y, ziel })
    }
    const rollen = () => {   // am Rand mitscrollen
      const d = y < 50 ? -12 : y > window.innerHeight - 70 ? 12 : 0
      if (d) { window.scrollBy(0, d); suchen() }
      takt = requestAnimationFrame(rollen)
    }
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return
      x = ev.clientX; y = ev.clientY
      if (!an) {
        if (Math.hypot(x - x0, y - y0) < 6) return
        an = true; document.body.classList.add('zieht'); takt = requestAnimationFrame(rollen)
      }
      ev.preventDefault(); suchen()
    }
    const ende = (ev) => {
      if (ev.pointerId !== undefined && ev.pointerId !== e.pointerId) return
      const fertig = an && ev.type === 'pointerup' && ziel
      const z = ziel
      if (an) window.addEventListener('click', schlucken, { capture: true, once: true })   // Loslassen ist kein Klick
      setTimeout(() => window.removeEventListener('click', schlucken, { capture: true }), 0)
      auf.current()
      if (fertig) fn.current(id, z)
    }
    const taste = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); auf.current() } }
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', ende)
    window.addEventListener('pointercancel', ende)
    window.addEventListener('keydown', taste, true)
    auf.current = () => {
      cancelAnimationFrame(takt); document.body.classList.remove('zieht'); setZug(null)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', ende)
      window.removeEventListener('pointercancel', ende); window.removeEventListener('keydown', taste, true)
      auf.current = () => {}
    }
  }
  return [zug, start]
}
const schlucken = (e) => { e.stopPropagation(); e.preventDefault() }
