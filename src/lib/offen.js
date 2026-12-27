/** Offene Posten: Was Kunden schulden und was wir ihnen schulden, nie miteinander verrechnet. Eine Rechnung für alle Seiten */
export function offeneListe(rows) {
  const cent = (x) => Math.round(Number(x.offen) * 100) || 0, l = rows || []
  const offen = l.filter((x) => cent(x) > 0), zuviel = l.filter((x) => cent(x) < 0)
  const summe = (a) => a.reduce((s, x) => s + cent(x), 0) / 100
  return { offen, summe: summe(offen), zuviel, guthaben: -summe(zuviel) || 0 }
}
export const anzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`

const MARKE = /^Storno der Zahlung Nr\. (\d+)/
export const stornoText = (id, grund) => `Storno der Zahlung Nr. ${id}: ${grund}`.slice(0, 250)
/** Welche Zahlungen lassen sich hier zurücknehmen? Eingänge, die weder storniert noch aus der Bank gebucht sind */
export function stornierbar(zahlungen) {
  const weg = new Set(zahlungen.map((z) => MARKE.exec(z.bemerkung || '')?.[1]).filter(Boolean))
  return new Set(zahlungen.filter((z) => Number(z.betrag) > 0 && !weg.has(String(z.id)) && !/^Bank: /.test(z.bemerkung || '')).map((z) => z.id))
}
