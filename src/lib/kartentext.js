// Speisekarte als Textbaustein für Freigaben: Name und Beschreibung, dazu der Preis, soweit er feststeht
import { round2 } from './steuer.js'
import { passt } from './suchtext.js'

/** Festpreis oder Summe der Einzelpreise. null, wenn ein Preis fehlt: lieber nachfragen als zu billig anbieten */
export function kartenPreis(p, stundensatz) {
  if (p.festpreis_netto != null) return Number(p.festpreis_netto) || null
  const l = p.paket_position || []
  let s = 0
  for (const x of l) {
    const preis = x.einzelpreis_netto != null ? Number(x.einzelpreis_netto) : x.einheit === 'Std' && !x.artikel_id ? stundensatz : null
    if (preis == null) return null
    s += round2(Number(x.menge) * preis)
  }
  return round2(s) || null
}
export const kartenText = (p) => `${p.name}${p.beschreibung ? `: ${p.beschreibung}` : ''}`
export const kartenSumme = (liste, stundensatz) => ({
  netto: round2(liste.reduce((s, p) => s + (kartenPreis(p, stundensatz) || 0), 0)),
  offen: liste.filter((p) => kartenPreis(p, stundensatz) == null).map((p) => p.name),
})
export const kartenSuche = (liste, t) => liste.filter((p) => !t.trim() || String(p.nr) === t.trim() || passt(t, [p.name, p.beschreibung])).slice(0, 30)
