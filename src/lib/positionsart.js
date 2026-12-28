import { pruefeRechnung } from './plausi.js'
import { positionNetto, round2 } from './steuer.js'

/** Arten von Positionen, jede mit eigener Farbe in der Liste */
export const ARTEN = { teil: 'Teil', zeit: 'Arbeit', paket: 'Paket', sonst: 'Sonstiges' }
/** Inhalt eines Pakets: kostet mit Absicht nichts */
export const inklusive = (p) => /^inkl\. /i.test(p.bezeichnung || '') && !Number(p.einzelpreis_netto)

export function positionsArt(p) {
  const kat = p.artikel?.kategorie
  if (['fremdleistung', 'gebuehr'].includes(kat) || Number(p.einzelpreis_netto) < 0) return 'sonst'
  if (inklusive(p) || p.einheit === 'pausch.') return 'paket'
  if (kat === 'arbeit' || /^(std|aw|h)$/i.test(p.einheit || '')) return 'zeit'
  return 'teil'
}

/** Netto je Art, nur was vorkommt: [{ art, anzahl, netto }] */
export function artSummen(pos) {
  return Object.keys(ARTEN).map((art) => { const l = pos.filter((p) => positionsArt(p) === art); return { art, anzahl: l.length, netto: round2(l.reduce((s, p) => s + positionNetto(p), 0)) } }).filter((x) => x.anzahl)
}

/** Ein Paket zieht seine „inkl.“-Zeilen mit */
export function block(pos, id) {
  const i = pos.findIndex((p) => p.id === id), ids = [id]
  if (i >= 0 && !inklusive(pos[i]) && pos[i].einheit === 'pausch.') for (let j = i + 1; j < pos.length && inklusive(pos[j]); j++) ids.push(pos[j].id)
  return ids
}

/** Nachbar-Tausche, die den Block vor oder hinter das Ziel bringen: { reihe, tausche: [[id, nachbar], …] } */
export function blockTausche(ids, teile, ziel, nach) {
  const rest = ids.filter((x) => !teile.includes(x)), z = rest.indexOf(ziel)
  if (z < 0 || !teile.length) return { reihe: ids, tausche: [] }
  const reihe = [...rest.slice(0, z + (nach ? 1 : 0)), ...teile, ...rest.slice(z + (nach ? 1 : 0))], jetzt = [...ids], tausche = []
  reihe.forEach((id, i) => { for (let j = jetzt.indexOf(id); j > i; j--) { tausche.push([id, jetzt[j - 1]]); [jetzt[j - 1], jetzt[j]] = [jetzt[j], jetzt[j - 1]] } })
  return { reihe, tausche }
}

/**
 * Plausibilität schon beim Schreiben. pos in Anzeige-Reihenfolge.
 * → { je: { positions-id: [{ stufe, text }] }, allgemein: [{ stufe, text }] }
 */
export function pruefePositionen(pos, { zeitMinuten = 0, stundensatz = null } = {}) {
  const l = pos.map((p, i) => ({ ...p, pos: i + 1 })), je = {}, allgemein = []
  // Kopfdaten prüft erst die Rechnung: hier neutral vorbelegt
  const h = pruefeRechnung({ pos: l, zeitMinuten, stundensatz, rechnung: { leistungsdatum: '2000-01-01' }, kunde: { strasse: '-', plz: '-', ort: '-' } })
  for (const { stufe, text, pos: nr } of h) nr ? (je[l[nr - 1].id] ||= []).push({ stufe, text }) : allgemein.push({ stufe, text })
  for (const p of l) {
    const neu = (text) => (je[p.id] ||= []).unshift({ stufe: 'warn', text: `Pos. ${p.pos}: ${text}` })
    if (Number(p.einzelpreis_netto) === 0 && Number(p.menge) > 0 && positionsArt(p) === 'zeit') neu('Arbeit ohne Preis. Stundensatz eintragen?')
    else if (Number(p.einzelpreis_netto) === 0 && Number(p.menge) > 0 && positionsArt(p) === 'teil' && !p.artikel?.kategorie) neu('Preis fehlt noch.')
    if (/^position$/i.test((p.bezeichnung || '').trim())) neu('Bezeichnung fehlt noch.')
  }
  const art = new Set(l.map(positionsArt))
  if (art.has('teil') && !art.has('zeit') && !art.has('paket') && !zeitMinuten) allgemein.push({ stufe: 'info', text: 'Nur Teile, keine Arbeit. Wird nichts eingebaut?' })
  return { je, allgemein }
}
