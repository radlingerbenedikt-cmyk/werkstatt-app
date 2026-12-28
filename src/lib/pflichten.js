// Pflichten und Nachweise (Migration 117). Reine Logik, testbar. Fristen legt der Betrieb fest, die App erinnert nur.
export const BALD = 30
const tage = (von, bis) => Math.round((Date.parse(bis) - Date.parse(von)) / 86400000)

/** Frist → { art: 'ohne' | 'spaet' | 'bald' | 'gut', text, farbe } */
export function frist(naechste, heute) {
  if (!naechste) return { art: 'ohne', text: 'kein Termin', farbe: 'grau' }
  const n = tage(heute, naechste)
  if (n < 0) return { art: 'spaet', text: n === -1 ? 'seit gestern überfällig' : `seit ${-n} Tagen überfällig`, farbe: 'rot' }
  if (n <= BALD) return { art: 'bald', text: n === 0 ? 'heute fällig' : n === 1 ? 'morgen fällig' : `in ${n} Tagen fällig`, farbe: 'gelb' }
  return { art: 'gut', text: 'in Ordnung', farbe: 'gruen' }
}
/** Nur der neueste Eintrag je Schlüssel zählt: Wer die Schulung aufgefrischt hat, ist nicht mehr fällig */
export function neueste(liste, schluessel, nach) {
  const m = new Map()
  for (const x of liste) { const k = schluessel(x), alt = m.get(k); if (!alt || String(nach(x) || '') > String(nach(alt) || '')) m.set(k, x) }
  return [...m.values()]
}
export const nachweiseAktuell = (l) => neueste(l.filter((n) => !n.storniert), (n) => `${n.mitarbeiter_id}|${n.art.trim().toLowerCase()}`, (n) => n.gueltig_bis || (n.erworben ? `9999-${n.erworben}` : '9999'))
export const themenAktuell = (l) => neueste(l.filter((u) => !u.storniert), (u) => u.thema.trim().toLowerCase(), (u) => u.datum)

/** Wie viel ist fällig oder bald fällig? Für „Heute zu tun“ */
export function faellig({ geraete = [], unterweisungen = [], nachweise = [] }, heute) {
  const zaehlt = (d) => ['spaet', 'bald'].includes(frist(d, heute).art)
  return geraete.filter((g) => g.aktiv && (g.gesperrt || zaehlt(g.naechste))).length + themenAktuell(unterweisungen).filter((u) => zaehlt(u.naechste)).length + nachweiseAktuell(nachweise).filter((n) => zaehlt(n.gueltig_bis)).length
}

export const HOCHVOLT = 'Hochvolt', KLIMA = 'Klima-Sachkunde'
export const istHochvolt = (kraftstoff) => /elektr|hybrid|wasserstoff|brennstoff/i.test(kraftstoff || '')
/** Wer hat heute einen gültigen Nachweis dieser Art? leute = aktive Mitarbeiter mit id und name */
export const berechtigt = (nachweise, art, leute, heute) => {
  const ids = new Set(nachweiseAktuell(nachweise).filter((n) => n.art.toLowerCase().startsWith(art.toLowerCase()) && (!n.gueltig_bis || n.gueltig_bis >= heute)).map((n) => n.mitarbeiter_id))
  return leute.filter((m) => ids.has(m.id)).map((m) => m.name)
}

export const GERAETE = ['Hebebühne', 'Wagenheber', 'Kompressor', 'Bremsenprüfstand', 'AU-Gerät', 'Scheinwerfer-Einstellgerät', 'Klimaservicegerät', 'Drehmomentschlüssel', 'Feuerlöscher', 'Verlängerungskabel', 'Leiter']
export const THEMEN = ['Hebebühne', 'Allgemeine Arbeitssicherheit', 'Brandschutz', 'Gefahrstoffe', 'Hochvolt-Fahrzeuge', 'Airbag und Gurtstraffer', 'Erste Hilfe']
export const NACHWEISE = [`${HOCHVOLT}-Qualifikation`, KLIMA, 'AU-Schulung', 'Airbag und Gurtstraffer', 'Ersthelfer', 'Brandschutzhelfer']
export const STOFFE = ['Altöl', 'Ölfilter', 'Bremsflüssigkeit', 'Kühlflüssigkeit', 'Altbatterien', 'Altreifen', 'Putzlappen', 'Lackreste', 'Schrott']
export const KAELTEMITTEL = ['R134a', 'R1234yf', 'R744']
export const VORGANG = { abgegeben: 'abgegeben', entnommen: 'entnommen', eingefuellt: 'eingefüllt' }

/** Summen je Stoff, Vorgang und Einheit für die Jahresübersicht */
export function stoffSummen(liste) {
  const m = new Map()
  for (const s of liste) { if (s.storniert) continue; const k = [s.stoff.trim(), s.vorgang, s.einheit].join('|'); m.set(k, (m.get(k) || 0) + Math.round(Number(s.menge) * 1000)) }
  return [...m].map(([k, n]) => { const [stoff, vorgang, einheit] = k.split('|'); return { stoff, vorgang, einheit, menge: n / 1000 } }).sort((a, b) => a.stoff.localeCompare(b.stoff, 'de') || a.vorgang.localeCompare(b.vorgang))
}
