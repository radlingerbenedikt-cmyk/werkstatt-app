// Teile für offene Aufträge: Was muss noch bestellt werden, was ist unterwegs? Reine Logik
export const KEIN_TEIL = ['arbeit', 'arbeitszeit', 'gebuehr', 'fremdleistung']
const STAND = { entwurf: 'entwurf', bestellt: 'unterwegs', geliefert: 'da' }

/**
 * positionen: [{ id, auftrag_id, artikel_id, menge, bestellposition_id, wareneingang_position_id, artikel }]
 * bestellstand: Map bestellposition_id → { status, … }, bestand: Map artikel_id → Menge im Lager
 * Lagerteile gehen in der Reihenfolge der Aufträge weg: Wer zuerst da war, bekommt sie.
 * Ergebnis je Position: stand 'fehlt' | 'lager' | 'entwurf' | 'unterwegs' | 'da', bei 'fehlt' mit imLager.
 */
export function teilebedarf(auftraege, positionen, bestellstand, bestand) {
  const reihe = new Map([...auftraege].sort((a, b) => a.annahme_am.localeCompare(b.annahme_am)).map((a, i) => [a.id, i]))
  const rest = new Map(bestand)
  return positionen
    .filter((p) => reihe.has(p.auftrag_id) && p.artikel_id && p.artikel && !KEIN_TEIL.includes(p.artikel.kategorie) && Number(p.menge) > 0)
    .sort((a, b) => reihe.get(a.auftrag_id) - reihe.get(b.auftrag_id) || a.pos - b.pos)
    .map((p) => {
      const b = bestellstand.get(p.bestellposition_id)
      if (p.wareneingang_position_id) return { ...p, stand: 'da' }
      if (b && STAND[b.status]) return { ...p, stand: STAND[b.status], bestellung: b }      // storniert zählt wie nicht bestellt
      if (!p.artikel.bestandsgefuehrt) return { ...p, stand: 'fehlt', imLager: null }
      const da = Math.max(0, Number(rest.get(p.artikel_id)) || 0), braucht = Number(p.menge)
      rest.set(p.artikel_id, Math.max(0, da - braucht))
      return { ...p, stand: da >= braucht ? 'lager' : 'fehlt', imLager: da }
    })
}

/** Ausgewählte Positionen in Bestellungen aufteilen: je Auftrag und Lieferant eine */
export function bestellpakete(zeilen, lieferantFuer) {
  const m = new Map()
  for (const z of zeilen) {
    const l = lieferantFuer(z)
    if (!l) throw new Error(`Für „${z.bezeichnung}“ fehlt der Lieferant.`)
    const k = `${z.auftrag_id}:${l}`
    if (!m.has(k)) m.set(k, { p_auftrag: z.auftrag_id, p_lieferant: l, p_positionen: [] })
    m.get(k).p_positionen.push(z.id)
  }
  return [...m.values()]
}
