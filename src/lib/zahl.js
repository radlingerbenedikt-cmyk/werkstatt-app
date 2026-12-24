/**
 * Zahlen, die jemand eintippt. „1.234,56“, „1234,56“ und „1234.56“ sind eindeutig. „1.200“ ist es nicht: Der eine meint
 * 1200, der andere 1,2. Dann wird nachgefragt statt geraten, sonst steht statt 1.200 € still 1,20 € auf der Rechnung.
 */
export function zahlLesen(eingabe) {
  if (typeof eingabe === 'number') { if (Number.isFinite(eingabe)) return eingabe; throw new Error('Das ist keine Zahl.') }
  const roh = String(eingabe ?? '').trim()
  const t = roh.replace(/[\s\u00a0\u202f€]/g, '').replace(/,-$/, '')
  if (!t) return null
  const fehler = () => new Error(`„${roh.slice(0, 30)}“ ist keine Zahl. Bitte zum Beispiel 1234,50 eingeben.`)
  if (/^-?[1-9]\d{0,2}\.\d{3}$/.test(t)) throw new Error(`„${roh}“ ist nicht eindeutig. Bitte ${t.replace('.', '')} oder ${t.replace('.', ',').replace(/0+$/, '').replace(/,$/, ',0')} eingeben.`)
  let s
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(t) || /^-?\d{1,3}(\.\d{3}){2,}$/.test(t)) s = t.replace(/\./g, '').replace(',', '.')
  else if (/^-?(\d+([.,]\d*)?|[.,]\d+)$/.test(t)) s = t.replace(',', '.')
  else throw fehler()
  const n = Number(s)
  if (!Number.isFinite(n)) throw fehler()
  return n
}

/** Ohne Fehlermeldung, für Anzeigen nebenbei: leer oder ungültig wird zum Ersatzwert */
export function zahlOder(eingabe, ersatz = null) {
  try { return zahlLesen(eingabe) ?? ersatz } catch { return ersatz }
}

/** Kilometer: Der Punkt trennt immer Tausender */
export function kmLesen(eingabe) {
  const t = String(eingabe ?? '').replace(/km/i, '').replace(/[.\s\u00a0\u202f]/g, '')
  if (!t) return null
  if (!/^\d{1,9}$/.test(t)) throw new Error('Bitte den km-Stand als ganze Zahl eingeben.')
  return Number(t)
}

/** Ganze Zahl in Grenzen, leer = null. Vertippt wird gemeldet: Number('29O98') wäre NaN und würde beim Speichern als „leer“ gelten */
export function ganzeZahl(eingabe, name, min, max) {
  const t = String(eingabe ?? '').trim()
  if (!t) return null
  const n = /^\d{1,15}$/.test(t) ? Number(t) : NaN
  if (!(n >= min && n <= max)) throw new Error(`${name}: Bitte eine ganze Zahl von ${min} bis ${max} eingeben, nicht „${t.slice(0, 30)}“.`)
  return n
}

/** Vorhandene Zahl fürs Eingabefeld: immer mit Komma, ohne Tausenderpunkt */
export const zahlFeld = (n) => (n == null ? '' : String(n).replace('.', ','))
/** Preis fürs Eingabefeld: mindestens zwei Nachkommastellen (5,50), genauere Preise bleiben vollständig (1,125) */
export const preisFeld = (n) => zahlFeld(n).replace(/^(-?\d+)(?:,(\d*))?$/, (_, g, k = '') => `${g},${k.padEnd(2, '0')}`)

/**
 * Beim Verlassen eines Feldes: speichern(text) nur, wenn wirklich etwas anderes eingetippt wurde. Unlesbares meldet speichern
 * als Fehler. Dann, und auch wenn das Speichern scheitert (undefined oder false), steht im Feld wieder der gültige Wert, damit niemand mit einer Zahl weiterarbeitet, die nicht gespeichert ist.
 */
export function feldSpeichern(e, alt, speichern) {
  const feld = e.target, text = feld.value
  if (text === feld.defaultValue) return
  if (zahlOder(text, NaN) === (alt == null ? NaN : Number(alt))) { feld.value = feld.defaultValue; return }   // gleicher Wert, nur anders getippt
  if (text.trim() && Number.isNaN(zahlOder(text, NaN))) feld.value = feld.defaultValue
  const r = speichern(text)
  r?.then?.((gut) => { if (!gut && feld.value === text) feld.value = feld.defaultValue })
  return r
}
