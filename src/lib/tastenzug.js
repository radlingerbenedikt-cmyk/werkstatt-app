// Ziehen ohne Maus: Leertaste hebt die Karte an, Pfeile oder Tab wählen das Ziel, Enter legt ab, Esc bricht ab
const ausgeloest = new WeakSet()
export const vonTaste = (e) => ausgeloest.has(e.nativeEvent || e)

/** Leertaste auf einer ziehbaren Karte kommt bei onPointerDown an. So muss keine Seite etwas Eigenes dafür tun. */
let nutzer = 0
const heben = (e) => {
  const el = e.target
  if (e.key !== ' ' || e.repeat || e.defaultPrevented || !el.matches?.('.ziehbar') || document.body.classList.contains('zieht')) return
  e.preventDefault()
  const p = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true, button: 0 })
  ausgeloest.add(p); el.dispatchEvent(p)
}
export function tastenAn() {
  if (!nutzer++) window.addEventListener('keydown', heben)
  return () => { if (!--nutzer) window.removeEventListener('keydown', heben) }
}

const RICHTUNG = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
/** Nächstes Ziel in Pfeilrichtung: möglichst nah und möglichst geradeaus. orte = [{ x, y, breite, hoehe }] */
export function naechstes(orte, jetzt, taste) {
  const [dx, dy] = RICHTUNG[taste], v = orte[jetzt], mx = (o) => o.x + o.breite / 2, my = (o) => o.y + o.hoehe / 2
  let best = -1, wert = Infinity
  orte.forEach((o, i) => {
    if (i === jetzt) return
    const vor = dx ? (mx(o) - mx(v)) * dx : (my(o) - my(v)) * dy
    if (vor < 4) return
    // Überlappt das Ziel die eigene Zeile oder Spalte, liegt es geradeaus
    const quer = dx ? Math.max(0, o.y - (v.y + v.hoehe), v.y - (o.y + o.hoehe)) : Math.max(0, o.x - (v.x + v.breite), v.x - (o.x + o.breite))
    if (vor + quer * 3 < wert) { wert = vor + quer * 3; best = i }
  })
  return best
}

let sprecher = null
/** Vorleseprogramme sagen an, wo die Karte gerade ist */
export function ansagen(text) {
  if (!sprecher?.isConnected) {
    sprecher = document.createElement('div'); sprecher.className = 'nur-vorlesen'; sprecher.id = 'zug-ansage'; sprecher.setAttribute('role', 'status'); sprecher.setAttribute('aria-live', 'assertive')
    document.body.append(sprecher)
  }
  sprecher.textContent = text
}

export const ziele = () => {
  const da = new Set()
  return [...document.querySelectorAll('[data-ziel]')].filter((el) => {
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height || da.has(el.dataset.ziel)) return false
    da.add(el.dataset.ziel); return true
  })
}
export const ort = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, breite: r.width, hoehe: r.height } }
export const zielName = (el) => el.getAttribute('aria-label') || el.querySelector('h2, h3, b')?.textContent || el.textContent.trim().slice(0, 40)

/** Nach dem Ablegen steht die Karte woanders neu: Fokus wieder dorthin, sonst beginnt man oben auf der Seite */
export function fokusFolgt(name) {
  const bis = Date.now() + 3000, uhr = setInterval(() => {
    if (Date.now() > bis) return clearInterval(uhr)
    if (document.activeElement && document.activeElement !== document.body) return
    ;[...document.querySelectorAll('.ziehbar')].find((e) => e.textContent.includes(name))?.focus({ preventScroll: true })
  }, 100)
}
