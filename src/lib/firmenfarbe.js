// Aus einer einzigen Firmenfarbe werden lesbare Töne für hell und dunkel (reine Rechnung, testbar)
export const FIRMA_STANDARD = '#7a4fb5'
export const farbeGueltig = (f) => (/^#[0-9a-f]{6}$/i.test(f || '') ? f.toLowerCase() : FIRMA_STANDARD)
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const hex = (c) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
export const mische = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t))
const helligkeit = (h) => { const [r, g, b] = rgb(h).map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const kontrast = (a, b) => { const x = helligkeit(a), y = helligkeit(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
/** Farbe so weit Richtung „zu“ schieben, bis sie auf allen Untergründen genug Kontrast hat */
export const bis = (f, zu, gegen, k) => { let t = 0, c = f; while (gegen.some((g) => kontrast(c, g) < k) && t < 1) c = mische(f, zu, t = Math.min(1, t + 0.02)); return c }

export function firmenToene(farbe) {
  const f = farbeGueltig(farbe), w = '#ffffff', n = '#000000'
  const sanft = mische(w, f, 0.13), hell = bis(f, n, [w], 4.8)
  const dunkel = bis(f, w, ['#161a20', '#242a33'], 5)
  return {
    light: {
      bg: mische('#f4f5f7', f, 0.035), line: mische('#e0e3e8', f, 0.08), side: mische('#14181e', f, 0.16), 'side-2': bis(mische('#252b33', f, 0.2), n, ['#a9b2bd'], 5.6),
      accent: hell, 'accent-hover': mische(hell, n, 0.14), 'accent-soft': sanft, 'accent-text': bis(f, n, [w, sanft], 5.2), 'on-accent': w, 'accent-2': mische(f, w, 0.4),
    },
    dark: {
      side: mische('#0a0d10', f, 0.07), 'side-2': mische('#12161b', f, 0.12),
      accent: dunkel, 'accent-hover': mische(dunkel, w, 0.18), 'accent-soft': mische('#161a20', f, 0.2), 'accent-text': bis(f, w, ['#161a20', '#242a33', mische('#1b2027', f, 0.2)], 7),
      'on-accent': kontrast(dunkel, '#0b0e12') >= 4.5 ? '#0b0e12' : w, 'accent-2': mische(f, n, 0.3),
    },
  }
}
