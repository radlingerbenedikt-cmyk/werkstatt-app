// Leihwagen: Belegung und Zustände (reine Logik, testbar)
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
  const tagEnde = new Date(start); tagEnde.setDate(tagEnde.getDate() + 1)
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
  if (wagen.naechste_hu && new Date(wagen.naechste_hu + 'T23:59:59') < ende(vertrag)) h.push('Die HU läuft vor der Rückgabe ab.')
  if (!wagen.versicherung) h.push('Beim Wagen ist keine Versicherung eingetragen.')
  if (vertrag.fahrer_geburtsdatum) { const g = new Date(vertrag.fahrer_geburtsdatum); if (new Date(g.getFullYear() + 18, g.getMonth(), g.getDate()) > heute) h.push('Der Fahrer ist unter 18.') }
  return h
}
