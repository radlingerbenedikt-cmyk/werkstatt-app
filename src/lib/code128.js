// Strichcode Code 128 (Zeichensatz B) als Folge von Balkenbreiten, für einfache Handscanner. Tabelle: ISO/IEC 15417
const MUSTER = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ')
/** Breiten abwechselnd Balken, Lücke, Balken … in Modulen */
export function code128(text) {
  const w = [...text].map((c) => c.charCodeAt(0) - 32)
  if (!w.length || w.some((x) => x < 0 || x > 94)) throw new Error('Zeichen im Strichcode nicht möglich')
  const pruef = w.reduce((s, x, i) => s + x * (i + 1), 104) % 103
  return [104, ...w, pruef, 106].flatMap((x) => [...MUSTER[x]].map(Number))
}
export const code128Breite = (text) => code128(text).reduce((a, b) => a + b, 0)
/** In eine PDF-Seite zeichnen; x, y = links unten, breite ohne die nötigen hellen Ränder */
export function code128Zeichnen(page, text, { x, y, breite, hoehe, color }) {
  const l = code128(text), modul = breite / l.reduce((a, b) => a + b, 0)
  let px = x
  l.forEach((n, i) => { if (i % 2 === 0) page.drawRectangle({ x: px, y, width: n * modul, height: hoehe, color }); px += n * modul })
}
