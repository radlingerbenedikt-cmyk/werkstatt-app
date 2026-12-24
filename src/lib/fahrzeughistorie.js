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
      key: 'a' + a.id, ziel: `/auftraege/${a.id}`, nr: a.auftragsnr, wann: a.fertig_am || a.annahme_am, km: a.km_stand, wunsch: a.kundenwunsch || '',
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

/** Gefahrene Kilometer seit dem Besuch, null wenn unbekannt oder unplausibel */
export const seitdem = (kmJetzt, kmDamals) => (kmJetzt > 0 && kmDamals > 0 && kmJetzt > kmDamals ? kmJetzt - kmDamals : null)
