// Die Karte, die beim Ziehen hochgehoben wird: ein Abbild, das am Zeiger hängt. Das Original bleibt blass an seinem Platz.
const MASSE = ['width', 'height', 'inline-size', 'block-size', 'min-width', 'max-width', 'min-height', 'max-height', 'transition', 'animation', 'perspective-origin', 'transform-origin']
const ruhig = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** griff = angefasstes Element. Liefert null, wenn das Abbild nichts bringt (Zeilengriff, sehr große Bausteine) */
export function zugBild(griff, x0, y0) {
  if (griff.matches('.griff') || griff.querySelectorAll('*').length > 60) return null
  const r = griff.getBoundingClientRect(), breite = Math.min(r.width, 280), hoehe = Math.min(r.height, 320)
  // Griffpunkt bleibt unter dem Zeiger, auch wenn ein großer Termin kleiner dargestellt wird
  const gx = Math.min(x0 - r.left, breite - 12), gy = Math.min(y0 - r.top, hoehe - 12)
  const karte = griff.cloneNode(true), von = [griff, ...griff.querySelectorAll('*')], nach = [karte, ...karte.querySelectorAll('*')]
  // Außerhalb seiner Umgebung verlöre das Abbild die Gestaltung: fertige Werte übernehmen
  von.forEach((e, i) => {
    const s = getComputedStyle(e), z = nach[i].style
    for (const n of s) if (!n.startsWith('--')) z.setProperty(n, s.getPropertyValue(n))
    if (e.tagName !== 'svg' && e.tagName !== 'I') MASSE.forEach((n) => z.removeProperty(n))
    ;['id', 'data-ziel', 'aria-label', 'title'].forEach((n) => nach[i].removeAttribute(n))
  })
  Object.assign(karte.style, { position: 'static', width: '100%', height: `${hoehe}px`, margin: '0', opacity: '1', visibility: 'visible', overflow: 'hidden', boxSizing: 'border-box', transform: 'none' })
  karte.tabIndex = -1
  const el = document.createElement('div')
  el.className = 'zug-bild'; el.setAttribute('aria-hidden', 'true'); el.style.width = `${breite}px`
  el.append(karte)
  document.body.append(el)
  document.body.classList.add('zug-mit-bild')
  const ort = (x, y) => `translate3d(${Math.round(x - gx)}px, ${Math.round(y - gy)}px, 0)`
  let letzte = ''
  const weg = (bilder, ms) => {
    document.body.classList.remove('zug-mit-bild')
    if (ruhig() || !el.animate) { el.remove(); return }
    el.animate(bilder, { duration: ms, easing: 'cubic-bezier(.2, .8, .2, 1)' }).finished.then(() => el.remove(), () => el.remove())
  }
  return {
    folgen: (x, y) => {
      letzte = ort(x, y); el.style.transform = letzte
      document.body.style.setProperty('--zug-x', `${Math.round(Math.min(x - gx, window.innerWidth - 230))}px`)
      document.body.style.setProperty('--zug-y', `${Math.round(Math.max(56, y - gy))}px`)
    },
    /** Abgelegt: Die Karte sinkt ein und gibt den Blick auf den neuen Platz frei */
    ablegen: () => weg([{ transform: letzte, opacity: 1 }, { transform: `${letzte} scale(.92)`, opacity: 0 }], 180),
    /** Abgebrochen: zurück an den alten Platz */
    zurueck: () => {
      const n = griff.isConnected ? griff.getBoundingClientRect() : r
      weg([{ transform: letzte, opacity: 1 }, { transform: `translate3d(${n.left}px, ${n.top}px, 0)`, opacity: .6 }], 260)
    },
  }
}
