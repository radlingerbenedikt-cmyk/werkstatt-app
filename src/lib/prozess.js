import { positionNetto, round2 } from './steuer.js'
import { kontaktText } from './kontakt.js'

/** Ampel je Auftrag: Wurde der vorgesehene Weg eingehalten? Farben: gruen, gelb (offen), rot (übersprungen oder dringend), grau (noch nicht dran) */
export const AMPEL_TEXT = { gruen: 'in Ordnung', gelb: 'offen', rot: 'prüfen', grau: 'noch nicht dran' }
const LAUFEND = ['angenommen', 'in_arbeit', 'fertig']

/**
 * checks: [{ art }] der Durchsicht, freigaben: [{ status, betrag_netto, gueltig_bis }]; undefined oder null = nicht geladen, dann fehlt dieser Punkt.
 * → [{ key, name, farbe, text }] oder [] bei abgeschlossenen Aufträgen
 */
export function prozess(a, { kunde = a?.kunde, checks, freigaben, positionen = [] } = {}) {
  if (!a || !LAUFEND.includes(a.status)) return []
  const arbeitet = a.status === 'in_arbeit', fertig = a.status === 'fertig', da = arbeitet || fertig || !!a.da_seit || !!a.unterschrieben_am, l = []
  const neu = (key, name, farbe, text) => l.push({ key, name, farbe, text })
  if (a.unterschrieben_am) neu('checkin', 'Check-in', 'gruen', 'Annahme gemacht und unterschrieben')
  else if (arbeitet || fertig) neu('checkin', 'Check-in', 'rot', 'Arbeit begonnen, aber keine Annahme mit Unterschrift')
  else neu('checkin', 'Check-in', a.da_seit ? 'gelb' : 'grau', a.da_seit ? 'Das Auto steht da, die Annahme fehlt noch' : 'Das Auto ist noch nicht da')

  if (a.fahrzeug_id !== null && checks) {
    const art = checks.some((c) => c.art === 'werkstatt') ? 'In der Werkstatt durchgesehen' : checks.length ? 'Bei der Annahme durchgesehen' : ''
    if (art) neu('durchsicht', 'Durchsicht', 'gruen', art)
    else neu('durchsicht', 'Durchsicht', fertig ? 'rot' : da ? 'gelb' : 'grau', fertig ? 'Fertig gemeldet, aber nicht durchgesehen' : da ? 'Noch nicht durchgesehen' : 'Kommt, wenn das Auto da ist')
  }
  const erreichbar = !!(kunde?.mobil || kunde?.telefon || kunde?.email)
  if (fertig) neu('kontakt', 'Kontakt', a.benachrichtigt_am ? 'gruen' : 'rot', a.benachrichtigt_am ? 'Der Kunde weiß, dass das Auto fertig ist' : 'Fertig, aber der Kunde weiß noch nicht Bescheid')
  else if (!erreichbar) neu('kontakt', 'Kontakt', 'rot', 'Keine Telefonnummer und keine E-Mail hinterlegt')
  else neu('kontakt', 'Kontakt', a.kontakt_weg ? 'gruen' : 'gelb', a.kontakt_weg ? `Erreichbar per ${kontaktText(a.kontakt_weg)}` : 'Noch nicht gefragt, wie der Kunde erreicht werden will')

  if (freigaben) {
    const wartet = freigaben.filter((f) => f.status === 'offen').length, ja = freigaben.filter((f) => f.status === 'freigegeben')
    const netto = round2(positionen.reduce((s, p) => s + positionNetto(p), 0)), grenze = a.kostengrenze == null ? null : round2(Number(a.kostengrenze) + ja.reduce((s, f) => s + Number(f.betrag_netto || 0), 0))
    const angebotOffen = ['offen', 'verschickt'].includes(a.angebot)
    if (angebotOffen && (arbeitet || fertig)) neu('freigabe', 'Freigabe', 'rot', 'Arbeit begonnen, obwohl das Angebot nicht zugesagt ist')
    else if (grenze != null && a.angebot !== 'zugesagt' && netto > grenze) neu('freigabe', 'Freigabe', 'rot', 'Über der Kostengrenze des Kunden. Erst fragen')
    else if (wartet) neu('freigabe', 'Freigabe', 'gelb', wartet === 1 ? 'Eine Anfrage wartet auf den Kunden' : `${wartet} Anfragen warten auf den Kunden`)
    else if (angebotOffen) neu('freigabe', 'Freigabe', 'gelb', a.angebot === 'verschickt' ? 'Das Angebot wartet auf Antwort' : 'Das Angebot muss noch raus')
    else neu('freigabe', 'Freigabe', 'gruen', a.angebot === 'zugesagt' ? 'Angebot zugesagt' : ja.length ? 'Vom Kunden freigegeben' : 'Nichts offen')
  }
  return l
}
const RANG = { rot: 3, gelb: 2, gruen: 1, grau: 0 }
/** Die schlechteste Farbe zählt */
export const gesamt = (l) => l.reduce((f, x) => (RANG[x.farbe] > RANG[f] ? x.farbe : f), 'grau')
