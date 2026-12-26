/** Vorlagen beim Anlegen: Bezeichnung → Art für die Online-Buchung (hebebuehne.art). Jede andere Bezeichnung ist frei eintippbar. */
export const PLATZ_VORLAGEN = [['Hebebühne', 'buehne', 'Bühne'], ['Grube', 'buehne'], ['Reifenplatz', 'reifenplatz'], ['Achsvermessung', 'platz'], ['Diagnoseplatz', 'platz'], ['Prüfstand', 'platz'], ['Karosserie', 'platz'], ['Lackierplatz', 'platz'], ['Aufbereitung', 'platz'], ['Stellplatz', 'platz']]
export const PLATZ_ARTEN = [['buehne', 'Hebebühne'], ['reifenplatz', 'Reifenplatz'], ['platz', 'Sonstiger Platz']]
export const AUFGABEN = ['Kfz-Mechatroniker', 'Meister', 'Azubi', 'Serviceberater', 'Karosserie', 'Lackierer', 'Reifen', 'Aufbereitung', 'Lager', 'Büro']

/** „Bühne 3“: die kleinste freie Nummer, auch wenn Plätze ausgeblendet sind (Namen gibt es nur einmal) */
export function naechsterName(stamm, plaetze = []) {
  const da = new Set(plaetze.map((p) => p.name.trim().toLowerCase()))
  for (let i = 1; ; i++) if (!da.has(`${stamm} ${i}`.toLowerCase())) return `${stamm} ${i}`
}
/** Zeile um eins verschieben. Ergebnis: nur die Zeilen, deren Nummer sich ändert */
export function verschieben(liste, id, um) {
  const l = [...liste], i = l.findIndex((x) => x.id === id), j = i + um
  if (i < 0 || j < 0 || j >= l.length) return []
  ;[l[i], l[j]] = [l[j], l[i]]
  return l.map((x, n) => ({ id: x.id, sort: n + 1, alt: x.sort })).filter((x) => x.alt !== x.sort).map(({ id: k, sort }) => ({ id: k, sort }))
}
export const platzArt = (p) => p.typ || PLATZ_ARTEN.find(([k]) => k === p.art)?.[1] || ''
