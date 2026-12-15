/** CSV-Hilfen: Trennzeichen erkennen, Anführungszeichen, Zeichensatz (UTF-8 oder Windows-1252) */

export function csvZeilen(text) {
  const trenner = (text.match(/;/g) || []).length > (text.match(/,/g) || []).length / 2 ? ';' : ','
  const zeilen = []
  let feld = ''
  let zeile = []
  let inQuote = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuote) {
      if (c === '"' && text[i + 1] === '"') { feld += '"'; i++ } else if (c === '"') inQuote = false
      else feld += c
    } else if (c === '"') inQuote = true
    else if (c === trenner) { zeile.push(feld); feld = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      zeile.push(feld); zeilen.push(zeile); zeile = []; feld = ''
    } else feld += c
  }
  if (feld || zeile.length) { zeile.push(feld); zeilen.push(zeile) }
  return zeilen.filter((z) => z.some((f) => f.trim()))
}

export function dekodiere(bytes) {
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  if (!utf8.includes('�')) return utf8
  return new TextDecoder('windows-1252').decode(bytes)
}
