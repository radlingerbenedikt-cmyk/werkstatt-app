// Optik: Bewegung, Glas, Farbverlauf und 3D. Liegt nur über der App, gilt je Gerät und lässt sich ganz abschalten.
// Alles hängt an Attributen von <html> (data-fx, data-glas …), die Stile stehen in src/optik.css.
import { flushSync } from 'react-dom'
import { istDunkel, setTheme, themeWahl } from './theme'
import { gueltig, MISCHUNG, STUFEN, stufeVon, TEMPO } from './optik-werte'

const KEY = 'werkstatt-optik', root = typeof document !== 'undefined' ? document.documentElement : null
const hoerer = new Set()
const ruhig = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** Ohne eigene Wahl: schwache Geräte ohne Unschärfe, die kostet am meisten */
const schwach = () => (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 2

let stand = null
export function optik() {
  if (stand) return stand
  let g = null
  try { g = JSON.parse(localStorage.getItem(KEY)) } catch { /* kein Speicher oder unlesbar */ }
  return (stand = g ? gueltig(g) : { ...gueltig(null), ...(schwach() ? { glas: false } : {}) })
}
export function optikAnwenden() {
  const o = optik()
  root.toggleAttribute('data-fx', stufeVon(o) !== 'aus')
  root.toggleAttribute('data-bewegung', o.bewegung && !ruhig())
  root.toggleAttribute('data-glas', o.glas)
  root.toggleAttribute('data-verlauf', o.verlauf)
  root.toggleAttribute('data-tiefe', o.tiefe && !ruhig())
  hoerer.forEach((f) => f(o))
}
export function setOptik(neu) {
  stand = gueltig({ ...optik(), ...neu })
  try { localStorage.setItem(KEY, JSON.stringify(stand)) } catch { /* gilt dann bis zum Schließen */ }
  optikAnwenden()
}
export const setStufe = (s) => setOptik(STUFEN[s])
export const aufOptik = (f) => { hoerer.add(f); return () => hoerer.delete(f) }
const bewegt = () => root.hasAttribute('data-bewegung')

/* ---------- Tag und Nacht: das neue Farbschema wächst als Kreis aus dem Schalter ---------- */
let wechsel = null
export function themaSanft(w, knopf) {
  const anders = istDunkel(w) !== istDunkel(themeWahl())
  wechsel?.skipTransition()
  if (!anders || !bewegt() || !document.startViewTransition || !knopf) return setTheme(w)
  const r = knopf.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
  const weit = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  const t = wechsel = document.startViewTransition(() => flushSync(() => setTheme(w)))
  const fertig = () => { if (wechsel === t) wechsel = null }
  t.finished.then(fertig, fertig)
  t.ready.then(() => root.animate({ clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${weit}px at ${x}px ${y}px)`] },
    { duration: TEMPO[optik().tempo].ms, easing: 'cubic-bezier(.45,.05,.55,.95)', fill: 'both', pseudoElement: '::view-transition-new(root)' }), () => {})
}
/* Während des Wechsels liegt ein Standbild über der Seite. Ein Klick beendet ihn und kommt trotzdem an */
let verschluckt = false
function klickRetten(e) {
  if (e.type === 'pointerdown') { verschluckt = !!wechsel && e.target === root; if (verschluckt) wechsel.skipTransition(); return }
  if (!verschluckt || e.target !== root) return
  verschluckt = false
  setTimeout(() => {
    const el = document.elementFromPoint(e.clientX, e.clientY)
    el?.closest('input, select, textarea, button, a, [tabindex]')?.focus({ preventScroll: true })
    el?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: e.clientX, clientY: e.clientY }))
  }, 60)
}

/* ---------- 3D: Karten ohne Eingaben neigen sich leicht zur Maus ---------- */
let karte = null
const gerade = () => { if (!karte) return; karte.classList.remove('fx-neigt'); karte.style.removeProperty('--rx'); karte.style.removeProperty('--ry'); karte = null }
function neigen(e) {
  if (e.pointerType !== 'mouse') return
  const k = root.hasAttribute('data-tiefe') && !e.buttons && !document.querySelector('.modal-bg') && !document.body.classList.contains('zieht') && e.target.closest?.('.card, .stat')
  const n = k && !k.querySelector('input, select, textarea, table, [draggable=true], .ziehbar, .modal-bg') ? k : null
  if (n !== karte) { gerade(); karte = n; n?.classList.add('fx-neigt') }
  if (!n) return
  const r = n.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, max = Math.min(2.5, (2.5 * 560) / r.width)
  n.style.setProperty('--mx', `${x * 100}%`); n.style.setProperty('--my', `${y * 100}%`)
  n.style.setProperty('--ry', `${((x - 0.5) * 2 * max).toFixed(2)}deg`); n.style.setProperty('--rx', `${((0.5 - y) * 2 * max).toFixed(2)}deg`)
}

/* ---------- Karten kommen beim ersten Öffnen einer Seite nacheinander herein ---------- */
const gesehen = new Set()
let ende = 0
export function seiteGeoeffnet(pfad) {
  const art = pfad.split('/').slice(0, 2).join('/')
  if (gesehen.has(art)) return
  gesehen.add(art)
  root.setAttribute('data-neue-seite', '')
  clearTimeout(ende); ende = setTimeout(() => root.removeAttribute('data-neue-seite'), 1100)
}

if (root) {
  optikAnwenden()
  const ruhe = () => root.classList.toggle('fx-pause', document.hidden || !document.hasFocus())
  for (const e of ['blur', 'focus']) window.addEventListener(e, ruhe)
  document.addEventListener('visibilitychange', ruhe)
  window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', optikAnwenden)
  document.addEventListener('pointermove', neigen, { passive: true })
  document.addEventListener('pointerdown', gerade, { passive: true })
  document.addEventListener('pointerleave', gerade)
  for (const e of ['pointerdown', 'click']) window.addEventListener(e, klickRetten, true)
}
export { MISCHUNG, STUFEN, stufeVon, TEMPO }
