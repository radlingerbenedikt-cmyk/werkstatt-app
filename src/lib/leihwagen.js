// Leihwagen: Belegung und Zustände (reine Logik, testbar)
import { ausLokal, isoDatum } from './format.js'
import { plusTage } from './kalender.js'
export const TANK = ['leer', '1/8', '1/4', '3/8', '1/2', '5/8', '3/4', '7/8', 'voll']
export const ende = (v) => new Date(v.verlaengert_bis || v.bis)
export const beginn = (v) => new Date(v.ausgabe_am || v.von)
export const ueberfaellig = (v, jetzt = new Date()) => v.status === 'ausgegeben' && ende(v) < jetzt

/** Zustand eines Wagens: unterwegs | ueberfaellig | reserviert (heute noch) | frei */
export function zustand(wagenId, vertraege, jetzt = new Date()) {
  const eigene = vertraege.filter((v) => v.leihwagen_id === wagenId)
  const raus = eigene.find((v) => v.status === 'ausgegeben')
  if (raus) return { art: ueberfaellig(raus, jetzt) ? 'ueberfaellig' : 'unterwegs', vertrag: raus }
  const naechste = eigene.filter((v) => v.status === 'reserviert' && ende(v) > jetzt).sort((a, b) => new Date(a.von) - new Date(b.von))[0]
  if (naechste && new Date(naechste.von) - jetzt < 12 * 3600e3) return { art: 'reserviert', vertrag: naechste }
  return { art: 'frei', vertrag: naechste || null }
}

/** Ist der Wagen im Zeitraum frei? (Anzeige – verbindlich prüft die Datenbank) */
export function istFrei(wagenId, vertraege, von, bis, jetzt = new Date()) {
  return !vertraege.some((v) => v.leihwagen_id === wagenId && ['reserviert', 'ausgegeben'].includes(v.status)
    && new Date(v.von) < bis && (v.status === 'ausgegeben' && ende(v) < jetzt ? jetzt : ende(v)) > von)
}

/** Verträge, die einen Tag [start, start+1) berühren */
export function amTag(vertraege, wagenId, start, jetzt = new Date()) {
  const tagEnde = plusTage(start, 1)
  return vertraege.filter((v) => {
    if (v.leihwagen_id !== wagenId || v.status === 'storniert') return false
    const e = v.rueckgabe_am ? new Date(v.rueckgabe_am) : ueberfaellig(v, jetzt) ? jetzt : ende(v)
    return beginn(v) < tagEnde && e > start
  })
}

/** Wer hatte den Wagen zu diesem Zeitpunkt? (z. B. Bußgeldbescheid) */
export function fahrerZu(vertraege, wagenId, zeitpunkt) {
  return vertraege.find((v) => v.leihwagen_id === wagenId && v.ausgabe_am && new Date(v.ausgabe_am) <= zeitpunkt && (!v.rueckgabe_am || new Date(v.rueckgabe_am) >= zeitpunkt)) || null
}

/** Warnungen vor der Ausgabe */
export function ausgabeHinweise(wagen, vertrag, heute = new Date()) {
  const h = []
  if (vertrag.art === 'miete' && !wagen.vermietfahrzeug) h.push('Der Wagen ist nicht als Selbstfahrervermietfahrzeug eingetragen. Vor einer Vermietung gegen Geld Zulassung und Versicherung klären.')
  if (wagen.naechste_hu && wagen.naechste_hu < isoDatum(ende(vertrag))) h.push('Die HU läuft vor der Rückgabe ab.')
  if (!wagen.versicherung) h.push('Beim Wagen ist keine Versicherung eingetragen.')
  if (vertrag.fahrer_geburtsdatum) { const g = vertrag.fahrer_geburtsdatum; if (`${Number(g.slice(0, 4)) + 18}${g.slice(4, 10)}` > isoDatum(heute)) h.push('Der Fahrer ist unter 18.') }
  return h
}

/** „24.12.2026 17:00“ → Zeitpunkt (Werkstattzeit), ohne Uhrzeit 17 Uhr. Den 31.02. gibt es nicht, also kein stiller 3. März. */
export function rueckgabeLesen(text) {
  const m = String(text).trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/)
  if (!m) throw new Error('Bitte als TT.MM.JJJJ HH:MM eingeben')
  const p2 = (x) => String(x).padStart(2, '0'), tag = `${m[3]}-${p2(m[2])}-${p2(m[1])}`
  const t = new Date(tag + 'T12:00:00Z'), std = Number(m[4] ?? 17), min = Number(m[5] ?? 0)
  if (Number.isNaN(+t) || t.toISOString().slice(0, 10) !== tag || std > 23 || min > 59) throw new Error('Dieses Datum oder diese Uhrzeit gibt es nicht')
  return ausLokal(`${tag}T${p2(std)}:${p2(min)}`)
}
