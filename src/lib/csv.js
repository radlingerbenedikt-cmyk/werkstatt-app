/** CSV-Hilfen: Trennzeichen erkennen, Anführungszeichen, Zeichensatz (UTF-8 oder Windows-1252) */

export function csvZeilen(text) {
  text = text.replace(/^\uFEFF/, '')
  const trenner = (text.match(/;/g) || []).length > (text.match(/,/g) || []).length / 2 ? ';' : ','
  const zeilen = []
  let feld = ''
  let zeile = []
  let inQuote = false
  let auf = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuote) {
      if (c === '"' && text[i + 1] === '"') { feld += '"'; i++ } else if (c === '"') inQuote = false
      else feld += c
    // Nur am Feldanfang: „Felge 15" Stahl“ ist ein Zollzeichen, keine Klammer um den Rest der Datei
    } else if (c === '"' && !feld.trim()) { inQuote = true; feld = ''; auf = zeilen.length + 1 }
    else if (c === trenner) { zeile.push(feld); feld = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      zeile.push(feld); zeilen.push(zeile); zeile = []; feld = ''
    } else feld += c
  }
  if (inQuote) throw new Error(`Die Datei ist unvollständig oder beschädigt: Ab Zeile ${auf} fehlt ein schließendes Anführungszeichen. Bitte neu exportieren.`)
  if (feld || zeile.length) { zeile.push(feld); zeilen.push(zeile) }
  return zeilen.filter((z) => z.some((f) => f.trim()))
}

export function dekodiere(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  if (!utf8.includes('�')) return utf8
  return new TextDecoder('windows-1252').decode(bytes)
}

/**
 * CSV für Excel/LibreOffice (Semikolon, BOM). Texte, die mit = + - @ Tab oder CR beginnen,
 * bekommen ein ' vorangestellt, damit sie beim Öffnen nicht als Formel ausgeführt werden
 * (CSV-Injection, z. B. ein Kundenname „=HYPERLINK(…)“). Zahlen bleiben Zahlen (Komma als Dezimalzeichen).
 */
export function csvExport(rows) {
  if (!rows.length) return ''
  const keys = Object.keys(rows[0])
  const esc = (v) => {
    if (v === null || v === undefined) return ''
    let s = typeof v === 'number' ? String(v).replace('.', ',') : String(v)
    if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = "'" + s
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return '﻿' + [keys.map(esc).join(';'), ...rows.map((r) => keys.map((k) => esc(r[k])).join(';'))].join('\r\n')
}
