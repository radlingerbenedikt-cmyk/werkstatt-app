// Dateien vom Computer auf die Seite ziehen: Welches Datei-Feld ist gemeint?

/** Passt Name oder Art zum accept-Text eines Datei-Feldes? Ohne Name (während des Ziehens) entscheidet nur die Art. */
export function passt({ name = '', type = '' }, accept = '') {
  const regeln = accept.toLowerCase().split(',').map((r) => r.trim()).filter(Boolean)
  const n = name.toLowerCase(), t = type.toLowerCase()
  if (!regeln.length || (!n && !t)) return true
  return regeln.some((r) => (r.startsWith('.') ? n ? n.endsWith(r) : ENDUNG[r]?.includes(t) : r.endsWith('/*') ? t.startsWith(r.slice(0, -1)) : t === r))
}
const ENDUNG = { '.pdf': ['application/pdf'], '.csv': ['text/csv', 'application/vnd.ms-excel'], '.txt': ['text/plain'], '.xml': ['text/xml', 'application/xml'], '.zip': ['application/zip', 'application/x-zip-compressed'] }

const sichtbar = (feld) => feld.parentElement?.getClientRects().length > 0

/**
 * Vom Mauszeiger aus nach außen gehen, bis ein Bereich ein passendes Datei-Feld enthält.
 * Genau eins: das ist es. Mehrere: nicht raten. Ein offenes Fenster (Dialog) wird nie verlassen.
 */
export function feldFinden(start, dateien, dokument = document) {
  const dialoge = dokument.querySelectorAll('.modal'), dialog = dialoge[dialoge.length - 1]
  const rand = dialog || dokument.body
  const felder = [...rand.querySelectorAll('input[type=file]')].filter((f) => !f.disabled && sichtbar(f) && dateien.every((d) => passt(d, f.accept)))
  if (!felder.length) return { grund: 'keins' }
  let bereich = start && rand.contains(start) ? start : rand
  while (bereich !== rand && !felder.some((f) => bereich.contains(f))) bereich = bereich.parentElement
  const drin = felder.filter((f) => bereich.contains(f))
  if (drin.length > 1) return { grund: 'mehrere' }
  // Zum Hervorheben: so weit nach außen, wie das Feld das einzige bleibt
  while (bereich !== rand && !bereich.matches('.card, .page, .modal') && felder.filter((f) => bereich.parentElement.contains(f)).length === 1) bereich = bereich.parentElement
  return { feld: drin[0], bereich }
}
