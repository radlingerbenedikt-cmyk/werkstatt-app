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
