// Text für die PDFs: Zeichen, Umbruch und Einpassen. Passt etwas ohnehin, bleibt das PDF Byte für Byte wie bisher.

// Die eingebaute Schrift kennt nur Westeuropa (WinAnsi)
const ERLAUBT = /[ -~\u00a0-ÿ€–—„“”‚‘’•…ŠšŽžŒœŸ]/
const ERSATZ = { ł: 'l', Ł: 'L', ı: 'i', đ: 'd', Đ: 'D', ħ: 'h', ŋ: 'n', ẞ: 'SS', '→': '->', '−': '-', '‑': '-', '‐': '-', '\u202f': ' ', '\u2009': ' ', '\u200b': '', '\ufe0f': '', '≤': '<=', '≥': '>=', '≈': 'ca. ' }
const zeichen = (c) => {
  if (ERLAUBT.test(c)) return c
  if (c in ERSATZ) return ERSATZ[c]
  const grund = c.normalize('NFD').replace(/\p{M}/gu, '')   // Doğan → Dogan statt Do?an
  return grund && [...grund].every((g) => ERLAUBT.test(g)) ? grund : '?'
}
/** Alles, was die Schrift nicht kann, lesbar ersetzen. Zeilenumbrüche bleiben. */
export const san = (s) => [...String(s ?? '').normalize('NFC')].map((c) => (c === '\n' ? c : zeichen(c))).join('')
/** Für einzelne Zeilen: Umbrüche werden Leerzeichen */
export const zeile = (s) => san(s).replace(/\s*\n\s*/g, ' ')

export function umbrechen(text, font, size, breite) {
  const zeilen = []
  for (const absatz of san(text).split('\n')) {
    let akt = ''
    for (const wort of absatz.split(' ')) {
      const test = akt ? akt + ' ' + wort : wort
      if (font.widthOfTextAtSize(test, size) <= breite) akt = test
      else {
        if (akt) zeilen.push(akt)
        akt = wort
        while (font.widthOfTextAtSize(akt, size) > breite && akt.length > 1) {
          let i = akt.length
          while (i > 1 && font.widthOfTextAtSize(akt.slice(0, i), size) > breite) i--
          zeilen.push(akt.slice(0, i))
          akt = akt.slice(i)
        }
      }
    }
    zeilen.push(akt)
  }
  return zeilen
}

/** Eine Zeile in die Breite einpassen: erst kleiner drucken (bis klein), dann mit … kürzen */
export function passend(text, font, size, breite, klein = size * 0.7) {
  let t = zeile(text)
  const w = font.widthOfTextAtSize(t, size)
  if (w <= breite) return { t, size }
  const s = Math.max(klein, Math.floor((size * breite / w) * 20) / 20)
  if (font.widthOfTextAtSize(t, s) <= breite) return { t, size: s }
  while (t && font.widthOfTextAtSize(`${t}…`, s) > breite) t = t.slice(0, -1)
  return { t: `${t.trimEnd()}…`, size: s }
}
