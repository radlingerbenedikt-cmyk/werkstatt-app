import { useEffect, useRef, useState } from 'react'
import { zugBild } from './zugbild.js'

/** Vor oder hinter dem Ziel einfügen? Bei schmalen Karten entscheidet links/rechts, bei breiten oben/unten. */
export function seite(r, x, y, breite) {
  return r.width < breite * 0.7 ? x > r.left + r.width / 2 : y > r.top + r.height / 2
}

/** Welche Nachbarn der Reihe nach tauschen, damit `id` vor oder hinter `ziel` steht? */
export function tauschFolge(ids, id, ziel, nach) {
  const i = ids.indexOf(id), z = ids.indexOf(ziel)
  if (i < 0 || z < 0 || i === z) return []
  const j = z + (nach ? 1 : 0) - (i < z ? 1 : 0)
  return i < j ? ids.slice(i + 1, j + 1) : ids.slice(j, i).reverse()
}

const HALTEN_MS = 350   // Finger: kurz halten, dann ziehen. Vorher ist es normales Blättern

/** Das Loslassen nach dem Ziehen ist kein Klick */
export function klickSchlucken() {
  const schlucken = (e) => { e.stopPropagation(); e.preventDefault() }
  window.addEventListener('click', schlucken, { capture: true, once: true })
  setTimeout(() => window.removeEventListener('click', schlucken, { capture: true }), 0)
}

/**
 * Ziehen mit Maus, Finger oder Stift. Ziele tragen data-ziel="…".
 * start(e, id, name) an onPointerDown. Maus: nach 6 Pixeln beginnt das Ziehen, vorher bleibt es ein Klick.
 * Finger: kurz halten; an Griffen mit touch-action: none sofort.
 * ablegen(id, ziel) mit ziel = { id, nach, el, x, y, dy }; dy = Abstand vom Griffpunkt zur Oberkante der Karte.
 * beginn(id) beim Losziehen, text(id, ziel) = Zusatzzeile am Schild, z. B. die neue Uhrzeit.
 */
export function useZiehen(ablegen, { beginn, text } = {}) {
  const [zug, setZug] = useState(null)
  const fn = useRef({}); fn.current = { ablegen, beginn, text }
  const auf = useRef(() => {})
  useEffect(() => () => auf.current(), [])
  const start = (e, id, name) => {
    if (e.button > 0 || e.isPrimary === false) return
    const griff = e.currentTarget, innen = e.target.closest('button, input, select, textarea, a')
    if (innen && innen !== griff && griff.contains(innen)) return   // Knöpfe und Felder auf der Karte bleiben bedienbar
    auf.current()
    const x0 = e.clientX, y0 = e.clientY, dy = y0 - griff.getBoundingClientRect().top
    const halten = e.pointerType === 'touch' && getComputedStyle(griff).touchAction !== 'none'
    let an = false, x = x0, y = y0, ziel = null, takt = 0, uhr = 0, vorher = '', bild = null
    const suchen = () => {
      const unter = document.elementFromPoint(x, y), el = unter?.closest('[data-ziel]')
      // In den Lücken zwischen den Bausteinen bleibt das letzte Ziel stehen
      if (el) ziel = { id: el.dataset.ziel, nach: seite(el.getBoundingClientRect(), x, y, el.parentElement.clientWidth), el, x, y, dy }
      else if (!unter?.closest('[data-ziel-bereich]')) ziel = null
      // Das Schild folgt ohne neues Zeichnen der Seite; gezeichnet wird nur, wenn sich das Ziel ändert
      if (bild) bild.folgen(x, y)
      else { document.body.style.setProperty('--zug-x', `${x}px`); document.body.style.setProperty('--zug-y', `${y}px`) }
      const zusatz = ziel && fn.current.text ? fn.current.text(id, ziel) : ''
      const jetzt = ziel ? `${ziel.id}|${ziel.nach}|${zusatz}` : '-'
      if (jetzt !== vorher) { vorher = jetzt; setZug({ id, name, ziel, text: zusatz }) }
    }
    const rollen = () => {   // am Rand mitscrollen
      const d = y < 50 ? -12 : y > window.innerHeight - 70 ? 12 : 0
      if (d) { window.scrollBy(0, d); suchen() }
      const breit = document.elementFromPoint(x, y)?.closest('[data-rollt]')   // breiter Plan am Handy: seitlich mitscrollen
      if (breit) {
        const r = breit.getBoundingClientRect(), s = x < r.left + 60 ? -8 : x > r.right - 36 ? 8 : 0, alt = breit.scrollLeft
        if (s) { breit.scrollLeft += s; if (breit.scrollLeft !== alt) suchen() }
      }
      takt = requestAnimationFrame(rollen)
    }
    const los = () => {
      an = true; bild = zugBild(griff, x0, y0); document.body.classList.add('zieht'); takt = requestAnimationFrame(rollen)
      fn.current.beginn?.(id); suchen()
    }
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return
      x = ev.clientX; y = ev.clientY
      if (!an) {
        const weg = Math.hypot(x - x0, y - y0)
        if (halten) { if (weg > 10) auf.current(); return }   // Finger wandert vor dem Halten: Blättern
        if (weg < 6) return
        los()
      }
      ev.preventDefault(); suchen()
    }
    const ende = (ev) => {
      if (ev.pointerId !== undefined && ev.pointerId !== e.pointerId) return
      const z = an && ev.type === 'pointerup' ? ziel : null
      if (an) klickSchlucken()
      if (z) { bild?.ablegen(); bild = null }
      auf.current()
      if (z) fn.current.ablegen(id, z)
    }
    const wischen = (ev) => { if (an && ev.cancelable) ev.preventDefault() }   // sonst blättert das Handy mit
    const menue = (ev) => { if (halten) ev.preventDefault() }                 // langes Drücken öffnet sonst ein Menü
    const taste = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); auf.current() } }
    if (halten) uhr = setTimeout(() => { los(); navigator.vibrate?.(15) }, HALTEN_MS)
    window.addEventListener('pointermove', move, { passive: false })
    window.addEventListener('pointerup', ende)
    window.addEventListener('pointercancel', ende)
    window.addEventListener('touchmove', wischen, { passive: false })
    window.addEventListener('contextmenu', menue)
    window.addEventListener('keydown', taste, true)
    auf.current = () => {
      clearTimeout(uhr); cancelAnimationFrame(takt); bild?.zurueck(); bild = null; document.body.classList.remove('zieht'); setZug(null)
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', ende)
      window.removeEventListener('pointercancel', ende); window.removeEventListener('touchmove', wischen)
      window.removeEventListener('contextmenu', menue); window.removeEventListener('keydown', taste, true)
      auf.current = () => {}
    }
  }
  return [zug, start]
}
