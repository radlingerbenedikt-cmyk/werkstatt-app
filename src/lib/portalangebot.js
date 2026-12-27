import { rechnungsDaten } from './rechnungsdaten.js'
import { isoDatum } from './format.js'

export const ANGEBOT_STAND = {
  offen: ['Wartet auf Ihre Antwort', 'gelb'], bestaetigt: ['Bestätigt', 'gruen'], abgelehnt: ['Abgelehnt', 'grau'], abgelaufen: ['Abgelaufen', 'grau'], erledigt: ['Erledigt', 'grau'],
}
/** Angebot aus dem Portal in das Format für das PDF. Es gilt der Stand, den der Kunde bestätigt, nicht der heutige im Auftrag */
export const angebotsDaten = (n, { firma, kunde } = {}) => rechnungsDaten(
  { status: 'entwurf', typ: 'angebot', rechnungsnr: n.nr, rechnungsdatum: isoDatum(new Date(n.erstellt_am)), km_stand: n.km_stand },
  n.positionen || [], { firma: { ...firma, kleinunternehmer: n.klein }, kunde, fahrzeug: n.fahrzeug })

/** Hat die Werkstatt nach dem Einstellen etwas geändert? Dann sieht der Kunde noch den alten Stand */
export function portalVeraltet(n, positionen, standard = 19) {
  const kern = (l) => JSON.stringify([...(l || [])].sort((a, b) => a.pos - b.pos).map((p) => [
    p.bezeichnung, p.einheit, p.ust_art || null, ...[p.menge, p.einzelpreis_netto, p.rabatt_prozent || 0, p.ust_satz ?? standard, p.altteil_netto || 0].map(Number)]))
  return !!n && kern(n.positionen) !== kern(positionen)
}
