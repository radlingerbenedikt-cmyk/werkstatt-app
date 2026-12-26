/**
 * Rechte des angemeldeten Kontos (Migration 096). Durchgesetzt werden sie in der Datenbank;
 * hier geht es nur darum, nichts anzubieten, was dann abgelehnt würde.
 * Unbekannt (Demo, offline, Migration fehlt) heißt: alles zeigen, die Datenbank entscheidet.
 */
export const RECHTE = [
  ['rechnungen', 'Rechnungen', 'Rechnungen, Zahlungen, Mahnungen und Umsatz sehen und bearbeiten'],
  ['bank', 'Bank', 'Kontostände und Umsätze sehen und zuordnen (nur zusammen mit Rechnungen)'],
  ['einkauf', 'Einkauf', 'Bestellungen, Wareneingang und Lieferanten bearbeiten'],
  ['lager', 'Lager', 'Bestand von Hand korrigieren und Inventur machen'],
  ['preise', 'Preise', 'Verkaufspreise, Pakete, Aktionen und Kundenaufschläge ändern'],
  ['loeschen', 'Löschen', 'Fotos, Dokumente und Zeitbuchungen löschen'],
  ['einstellungen', 'Einstellungen', 'Werkstatt einstellen. Bankverbindung und Steuerangaben ändern weiter nur Chefs'],
]
const ALLE = RECHTE.map(([k]) => k)
export const VORLAGEN = [
  ['Werkstatt', []],                                                 // Mechaniker, Azubi: keine Rechnungen, kein Umsatz, keine Konten
  ['Lager', ['einkauf', 'lager']],
  ['Annahme', ['rechnungen', 'einkauf']],                            // Serviceberater: schreibt Rechnungen, sieht keine Kontostände
  ['Meister', ['rechnungen', 'einkauf', 'lager', 'preise', 'loeschen']],
  ['Buchhaltung', ['rechnungen', 'bank']],
  ['Büro', ['rechnungen', 'bank', 'einkauf', 'preise']],
  ['Alles', ALLE],
]
export const rechtName = (k) => RECHTE.find(([r]) => r === k)?.[1] || k

/** Ankreuzen: Bank braucht Rechnungen, ohne Rechnungen gibt es keine Bank */
export function umschalten(rechte, k, an) {
  const s = new Set(rechte)
  if (an) { s.add(k); if (k === 'bank') s.add('rechnungen') } else { s.delete(k); if (k === 'rechnungen') s.delete('bank') }
  return ALLE.filter((r) => s.has(r))
}
/** „Büro“, „Einkauf, Lager“ oder „Nur Werkstatt“ */
export function rechteText(rechte) {
  if (!rechte) return '–'
  const l = ALLE.filter((r) => rechte.includes(r))
  const v = VORLAGEN.find(([, r]) => r.length === l.length && r.every((x) => l.includes(x)))
  return v ? (v[1].length ? v[0] : 'Nur Werkstatt') : l.map(rechtName).join(', ')
}

/** Was dieses Konto nicht zu sehen bekommt, in Worten für den Chef */
export function bleibtVerborgen(rechte) {
  const l = []
  if (!rechte?.includes('rechnungen')) l.push('Rechnungen, Umsatz und offene Posten')
  if (!rechte?.includes('bank')) l.push('Kontostände und Kontoumsätze')
  return l
}

let stand = null, chef = true   // chef unbekannt: anzeigen, die Datenbank gibt Namen nur an Chefs heraus
const hoerer = new Set()
export function rechteMerken(liste, istChef) {
  const c = istChef !== false
  const neu = Array.isArray(liste) ? ALLE.filter((r) => liste.includes(r)) : null
  if (String(neu) === String(stand) && (neu === null) === (stand === null) && c === chef) return
  stand = neu; chef = c
  hoerer.forEach((f) => f())
}
export const rechteStand = () => stand
export const rechteHoeren = (f) => { hoerer.add(f); return () => hoerer.delete(f) }
export const darf = (k, rechte = stand) => (k === 'chef' ? chef : !k || !rechte || rechte.includes(k))

const SEITEN = {
  rechnungen: 'rechnungen', mahnwesen: 'rechnungen', nachkalkulation: 'rechnungen', kooperation: 'rechnungen', steuerberater: 'rechnungen', bank: 'bank',
  bestellungen: 'einkauf', wareneingang: 'einkauf', 'teile-zuordnen': 'einkauf', posteingang: 'einkauf', lieferanten: 'einkauf', hu: 'einkauf',
  inventur: 'lager', pakete: 'preise', datenuebernahme: 'einstellungen',
}
/** Welches Recht eine Seite braucht (null: keins) */
export const seitenRecht = (pfad) => { const k = String(pfad).split(/[/?]/)[1] || ''; return Object.hasOwn(SEITEN, k) ? SEITEN[k] : null }

const BAUSTEINE = { chef: ['stempel'], rechnungen: ['rechnungen', 'tag', 'zahlen', 'trend', 'kz_umsatz', 'kz_ertrag', 'kz_op', 'kz_koop', 'kz_mahn', 'kz_stunde'], bank: ['kz_bank'], einkauf: ['skonto', 'kz_skonto', 'posteingang'] }
/** Baustein der Übersicht: Ohne Recht stünde dort „0 €“, und das wäre falsch */
export const bausteinRecht = (id) => Object.keys(BAUSTEINE).find((r) => BAUSTEINE[r].includes(id)) || null
