// Dokumente für Versicherung und Leihwagen: Platzhalter füllen (reine Logik, testbar).
import { datum, eur } from './format.js'

export const PLATZHALTER = {
  firma: 'Name der Werkstatt', firma_adresse: 'Adresse der Werkstatt', iban: 'IBAN der Werkstatt',
  kunde: 'Name des Kunden', kunde_adresse: 'Adresse des Kunden', auftrag: 'Auftragsnummer',
  fahrzeug: 'Marke und Modell', kennzeichen: 'Kennzeichen', fin: 'Fahrgestellnummer',
  unfall_datum: 'Unfalldatum', unfall_ort: 'Unfallort', hergang: 'Unfallhergang',
  versicherung: 'Versicherung', schadennummer: 'Schadennummer', versicherungsnr: 'Versicherungsnummer',
  gegner: 'Unfallgegner', gegner_kennzeichen: 'Kennzeichen des Gegners', gutachter: 'Sachverständiger',
  anwalt: 'Rechtsanwalt', selbstbeteiligung: 'Selbstbeteiligung', reparaturkosten: 'Reparaturkosten brutto',
  reparatur_von: 'Reparatur von', reparatur_bis: 'Reparatur bis', datum: 'heutiges Datum',
}
export const LUECKE = '____________'

const adresse = (x) => [x?.strasse, [x?.plz, x?.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ')

export function dokumentDaten({ firma, auftrag, kunde, fahrzeug, unfall, brutto, heute = new Date() }) {
  const u = unfall || {}
  return {
    firma: firma?.name, firma_adresse: adresse(firma), iban: firma?.iban,
    kunde: kunde?.anzeigename, kunde_adresse: adresse(kunde), auftrag: auftrag?.auftragsnr,
    fahrzeug: [fahrzeug?.marke, fahrzeug?.modell].filter(Boolean).join(' '), kennzeichen: fahrzeug?.kennzeichen, fin: fahrzeug?.fin,
    unfall_datum: u.unfall_am && datum(u.unfall_am), unfall_ort: u.unfall_ort, hergang: u.hergang,
    versicherung: u.versicherung, schadennummer: u.schadennummer, versicherungsnr: u.versicherungsnr,
    gegner: u.gegner_name, gegner_kennzeichen: u.gegner_kennzeichen, gutachter: u.gutachter, anwalt: u.anwalt,
    selbstbeteiligung: u.selbstbeteiligung != null && u.selbstbeteiligung !== '' ? eur(u.selbstbeteiligung) : null,
    reparaturkosten: brutto > 0 ? eur(brutto) : null,
    reparatur_von: auftrag?.annahme_am && datum(auftrag.annahme_am), reparatur_bis: auftrag?.fertig_am && datum(auftrag.fertig_am),
    datum: datum(heute),
  }
}

/** Ersetzt {{platzhalter}}; Fehlendes wird zur Lücke zum Ausfüllen und in `fehlt` gemeldet */
export function fuelle(text, daten) {
  const fehlt = new Set()
  const out = String(text || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, roh) => {
    const k = roh.toLowerCase()
    const w = daten[k]
    if (w === null || w === undefined || String(w).trim() === '') { fehlt.add(PLATZHALTER[k] || `unbekannter Platzhalter „${roh}“`); return LUECKE }
    return String(w)
  })
  return { text: out, fehlt: [...fehlt] }
}

/** Welche Vorlagen passen zur Schadensart? */
export function vorlagenFuer(vorlagen, art) {
  return vorlagen.filter((v) => v.bereich === 'unfall' && v.aktiv && !(v.id === 'abtretung' && art !== 'haftpflicht') && !(v.id === 'zahlungsanweisung_kasko' && art === 'haftpflicht'))
}
