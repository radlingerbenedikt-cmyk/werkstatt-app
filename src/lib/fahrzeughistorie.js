// Was wurde an einem Auto wann gemacht, mit welchen Teilen und welchen Nummern? Reine Logik, testbar.
import { passt } from './suchtext.js'

/** Nummern einer Position: eigene Artikelnummer, Herstellernummer und, falls abweichend, die Bestellnummer beim Händler */
export function teilNummern(p) {
  const a = p.artikel || {}
  return [...new Set([a.artikelnr, a.herstellernr, p.bestellposition?.artikelnr].map((x) => String(x || '').trim()).filter(Boolean))]
}
/** Kein Teil: Arbeitszeit, Pauschalen, Gebühren. Freie Positionen verraten es nur über die Einheit */
export const istArbeit = (p) => ['arbeit', 'fremdleistung', 'gebuehr'].includes(p.artikel?.kategorie) || /^(std|h$|aw|pausch)/i.test(p.einheit || '')

const positionen = (l) => [...(l || [])].sort((a, b) => a.pos - b.pos).map((p) => ({ ...p, nummern: teilNummern(p), hersteller: p.artikel?.hersteller || '', arbeit: istArbeit(p) }))

/**
 * Aufträge und Rechnungen ohne Auftrag als Besuche, der neueste zuerst. Stornierte Aufträge zählen nicht, denn da wurde nichts gemacht.
 * Rechnungen, die durch ein Storno aufgehoben sind, ebenfalls nicht.
 */
export function besuche(auftraege, rechnungen = []) {
  const aufgehoben = new Set(rechnungen.map((r) => r.storno_von_id).filter(Boolean))
  return [
    ...auftraege.filter((a) => a.status !== 'storniert').map((a) => ({
      key: 'a' + a.id, ziel: `/auftraege/${a.id}`, nr: a.auftragsnr, wann: a.fertig_am || a.annahme_am, angenommen: a.annahme_am, km: a.km_stand, wunsch: a.kundenwunsch || '',
      offen: ['angenommen', 'in_arbeit'].includes(a.status), positionen: positionen(a.auftragsposition) })),
    ...rechnungen.filter((r) => r.typ === 'rechnung' && !r.auftrag_id && !aufgehoben.has(r.id)).map((r) => ({
      key: 'r' + r.id, ziel: `/rechnungen/${r.id}`, nr: r.rechnungsnr, wann: r.leistungsdatum || r.rechnungsdatum, km: r.km_stand, wunsch: '', offen: false, positionen: positionen(r.rechnungsposition) })),
  ].sort((x, y) => new Date(y.wann) - new Date(x.wann))
}

/** Suche nach Teil, Nummer oder Arbeit. Trifft der Besuch selbst (Wunsch, Nummer), bleiben alle seine Positionen stehen */
export function filtern(liste, text, nurTeile = false) {
  const t = text.trim()
  return liste.flatMap((b) => {
    const pos = b.positionen.filter((p) => !nurTeile || !p.arbeit)
    if (!t) return nurTeile && !pos.length ? [] : [{ ...b, positionen: pos }]
    const treffer = pos.filter((p) => passt(t, [p.bezeichnung, p.hersteller, ...p.nummern]))
    if (treffer.length) return [{ ...b, positionen: treffer }]
    return !nurTeile && passt(t, [b.wunsch, b.nr]) ? [{ ...b, positionen: pos }] : []
  })
}

/**
 * km-Stände mit Datum aus Aufträgen, Rechnungen und dem Fahrzeug selbst, der neueste zuerst.
 * weniger: Der Stand liegt unter einem früheren. Das kann ein Tippfehler sein, deshalb bleibt er stehen und wird nur markiert.
 */
export function kmVerlauf(besucheListe, fahrzeug) {
  const l = besucheListe.filter((b) => b.km > 0).map((b) => ({ tag: String(b.angenommen || b.wann).slice(0, 10), km: Number(b.km), nr: b.nr, ziel: b.ziel }))
  if (fahrzeug?.km_stand > 0 && fahrzeug.km_datum && !l.some((x) => x.km === Number(fahrzeug.km_stand))) l.push({ tag: fahrzeug.km_datum, km: Number(fahrzeug.km_stand), nr: 'am Fahrzeug eingetragen' })
  l.sort((a, b) => a.tag.localeCompare(b.tag) || a.km - b.km)
  let hoch = 0
  for (const x of l) { x.weniger = x.km < hoch; hoch = Math.max(hoch, x.km) }
  return l.reverse()
}
/** Gerundete Kilometer im Jahr, null unter einem halben Jahr oder bei widersprüchlichen Ständen */
export function kmImJahr(verlauf) {
  if (verlauf.length < 2 || verlauf.some((x) => x.weniger)) return null
  const neu = verlauf[0], alt = verlauf.at(-1), tage = (Date.parse(neu.tag) - Date.parse(alt.tag)) / 86400000
  return tage >= 180 && neu.km > alt.km ? Math.round((neu.km - alt.km) / tage * 365 / 100) * 100 : null
}

/** Gefahrene Kilometer seit dem Besuch, null wenn unbekannt oder unplausibel */
export const seitdem = (kmJetzt, kmDamals) => (kmJetzt > 0 && kmDamals > 0 && kmJetzt > kmDamals ? kmJetzt - kmDamals : null)
