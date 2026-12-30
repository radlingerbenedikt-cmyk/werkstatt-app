import { isoDatum } from './format.js'

/**
 * Plausi-Wächter: prüft einen Rechnungsentwurf vor dem Festschreiben auf typische
 * Fehler, die Geld kosten. Liefert Hinweise, blockiert aber nichts.
 *   stufe 'warn' = wahrscheinlich ein Fehler, 'info' = bitte kurz prüfen
 */
const netto = (p) => Number(p.menge) * Number(p.einzelpreis_netto) * (1 - Number(p.rabatt_prozent || 0) / 100)
const kat = (p) => p.artikel?.kategorie || p.kategorie || null
const nr = (p) => String(p.artikel?.artikelnr || p.artikelnr || '')
const txt = (p) => String(p.bezeichnung || '')
const eur = (n) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(n)
const std = (min) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')} h`

/** Was seit dem Rechnungsentwurf im Auftrag dazukam oder mehr wurde: [{ name, menge, teilweise }] */
export function fehltAufRechnung(auftragPos = [], pos = []) {
  const schluessel = (p) => p.artikel_id || txt(p).trim().toLowerCase()
  const summe = (liste) => {
    const m = new Map()
    for (const p of liste) { const k = schluessel(p), e = m.get(k) || { name: txt(p), menge: 0 }; e.menge += Number(p.menge); m.set(k, e) }
    return m
  }
  const da = summe(pos)
  return [...summe(auftragPos)].map(([k, e]) => ({ name: e.name, menge: Math.round((e.menge - (da.get(k)?.menge || 0)) * 1000) / 1000, teilweise: da.has(k) })).filter((e) => e.menge > 0)
}

export function pruefeRechnung({ pos = [], rechnung = {}, kunde = {}, zeitMinuten = 0, stundensatz = null, auftragPos = [] } = {}) {
  const h = []
  const add = (stufe, text, posNr) => h.push({ stufe, text, pos: posNr ?? null })
  if (rechnung.typ === 'storno') return h
  for (const t of fehltAufRechnung(auftragPos, pos)) add('warn', `Steht im Auftrag, aber nicht${t.teilweise ? ' vollständig' : ''} auf der Rechnung: ${t.menge} × „${t.name}“.`)

  for (const p of pos) {
    const n = netto(p)
    const ek = p.ek_netto != null ? Number(p.ek_netto) : null
    const menge = Number(p.menge)
    if (ek != null && ek > 0 && menge > 0 && Number(p.einzelpreis_netto) > 0 && Number(p.einzelpreis_netto) * (1 - Number(p.rabatt_prozent || 0) / 100) < ek) {
      add('warn', `Pos. ${p.pos} „${txt(p)}“: Verkauf unter Einkauf (${eur(Number(p.einzelpreis_netto))} statt mind. ${eur(ek)} netto).`, p.pos)
    }
    if (n === 0 && menge > 0 && !/^inkl\. /i.test(txt(p)) && ['teil', 'oel', 'reifen'].includes(kat(p))) {
      add('warn', `Pos. ${p.pos} „${txt(p)}“ kostet 0 € – vergessen oder bewusst geschenkt?`, p.pos)
    }
    if (Number(p.einzelpreis_netto) === 0 && menge > 0 && p.einheit === 'pausch.' && !/^inkl\. /i.test(txt(p))) add('warn', `Pos. ${p.pos} „${txt(p)}“: Preis fehlt noch.`, p.pos)
    if (Number(p.rabatt_prozent) > 25) add('info', `Pos. ${p.pos}: ${p.rabatt_prozent} % Rabatt – so gewollt?`, p.pos)
    if (menge > 0 && ['teil', 'oel', 'reifen'].includes(kat(p)) && ek == null) {
      add('info', `Pos. ${p.pos} „${txt(p)}“ hat keinen Einkaufspreis – die Nachkalkulation wird ungenau.`, p.pos)
    }
  }

  const gesamt = pos.reduce((s, p) => s + netto(p), 0)
  if (gesamt < 0) add('warn', `Der Rechnungsbetrag ist negativ (${eur(gesamt)} netto). Für eine Gutschrift zu einer Rechnung bitte dort „Stornieren“ benutzen.`)

  // Doppelte Artikel
  const gesehen = new Map()
  for (const p of pos) {
    const key = p.artikel_id || null
    if (!key) continue
    if (gesehen.has(key)) add('info', `„${txt(p)}“ steht doppelt drin (Pos. ${gesehen.get(key)} und ${p.pos}).`, p.pos)
    else gesehen.set(key, p.pos)
  }

  // Gebühren, die gerne vergessen werden
  const hatOel = pos.some((p) => kat(p) === 'oel' && Number(p.menge) >= 2)
  const hatAltoel = pos.some((p) => /altöl|altoel/i.test(txt(p)) || /ALTOEL/i.test(nr(p)))
  if (hatOel && !hatAltoel) add('warn', 'Motoröl berechnet, aber keine Altöl-Entsorgung.')
  // Pfand entfällt, wenn die Batterie eingebaut ist (§ 19 BattDG)
  const batterie = pos.some((p) => Number(p.menge) > 0 && kat(p) !== 'arbeit' && /(starter|auto|fahrzeug)batterie|\bbatterie\b.*\bAh\b|\b\d+ ?Ah\b.*\bbatterie\b/i.test(txt(p)))
  if (batterie && !pos.some((p) => kat(p) === 'arbeit' || /pfand/i.test(txt(p)))) add('info', 'Starterbatterie ohne Einbau verkauft. Gibt der Kunde keine alte Batterie zurück, sind 7,50 € Pfand Pflicht.')
  const neueReifen = pos.filter((p) => kat(p) === 'reifen' && Number(p.menge) > 0).reduce((s, p) => s + Number(p.menge), 0)
  if (neueReifen > 0) {
    if (!pos.some((p) => /altreifen|entsorg/i.test(txt(p)) || /ALTREIFEN/i.test(nr(p)))) add('info', `${neueReifen} neue Reifen, aber keine Altreifen-Entsorgung – nimmt der Kunde die alten mit?`)
    if (!pos.some((p) => /montage|wuchten/i.test(txt(p)))) add('info', 'Neue Reifen ohne Montage/Wuchten – so gewollt?')
  }

  // Arbeitszeit gegen berechnete Arbeit
  const arbeit = pos.filter((p) => kat(p) === 'arbeit' || /^(std|aw)/i.test(p.einheit || ''))
  const arbeitEur = arbeit.reduce((s, p) => s + netto(p), 0)
  if (zeitMinuten >= 30 && arbeit.length === 0) {
    add('warn', `${std(zeitMinuten)} Arbeitszeit gestoppt, aber keine Arbeit berechnet.`)
  } else if (zeitMinuten >= 30 && stundensatz > 0) {
    const berechnetMin = (arbeitEur / stundensatz) * 60
    if (berechnetMin < zeitMinuten * 0.6) add('info', `Gestoppt ${std(zeitMinuten)}, berechnet entspricht etwa ${std(berechnetMin)} – Zeit nachberechnen?`)
  }

  // Kopfdaten
  if (rechnung.fahrzeug_id && !rechnung.km_stand) add('info', 'km-Stand fehlt – wichtig für Gewährleistung und Serviceheft.')
  if (!rechnung.leistungsdatum) add('warn', 'Leistungsdatum fehlt (Pflichtangabe).')
  else if (rechnung.leistungsdatum > isoDatum()) add('info', 'Leistungsdatum liegt in der Zukunft.')
  if (!kunde.strasse || !kunde.plz || !kunde.ort) {
    const summe = pos.reduce((s, p) => s + netto(p), 0) * 1.19
    if (summe > 250) add('warn', 'Kundenadresse unvollständig – über 250 € brutto ist die vollständige Anschrift Pflicht.')
  }
  if (kunde.typ === 'gewerbe' && !kunde.email) add('info', 'Gewerbekunde ohne E-Mail – E-Rechnung kann nicht verschickt werden.')

  return h.sort((a, b) => (a.stufe === b.stufe ? 0 : a.stufe === 'warn' ? -1 : 1))
}
