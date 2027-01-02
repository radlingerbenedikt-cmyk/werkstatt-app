import { inklusive, positionsArt } from './positionsart.js'
import { positionNetto } from './steuer.js'

/**
 * Plausi-Wächter, zweiter Teil: schlägt Arbeiten und Gebühren vor, die zu den Teilen passen, aber noch fehlen.
 * Er trägt nie selbst etwas ein. Preise kommen aus dem Artikelstamm oder vom Stundensatz, nie geschätzt.
 */
const txt = (p) => String(p.bezeichnung || '')
const kat = (p) => p.artikel?.kategorie || null
const BREMSE = /brems(en)?[- ]?(belag|beläg|klotz|klötz|scheibe|trommel|backe|sattel|sättel)/i

// teil: was verbaut wird · arbeit: woran man erkennt, dass die Arbeit schon dasteht · name: so steht sie in der Rechnung
const EINBAU = [
  { id: 'bremse', teil: BREMSE, arbeit: /brems/i, name: 'Bremsen erneuern', was: 'Bremsenteile' },
  { id: 'batterie', teil: /(starter|auto|fahrzeug)batterie|\bbatterie\b.*\bAh\b|\b\d+ ?Ah\b.*\bbatterie\b/i, arbeit: /batterie/i, name: 'Batterie einbauen und anlernen', was: 'Batterie' },
  { id: 'zahnriemen', teil: /zahnriemen|steuerkette/i, arbeit: /zahnriemen|steuerkette/i, name: 'Zahnriemen oder Steuerkette erneuern', was: 'Zahnriemen oder Steuerkette' },
  { id: 'wasserpumpe', teil: /wasserpumpe/i, arbeit: /wasserpumpe|zahnriemen/i, name: 'Wasserpumpe erneuern', was: 'Wasserpumpe' },
  { id: 'daempfer', teil: /sto(ß|ss)dämpfer|federbein|fahrwerksfeder/i, arbeit: /dämpfer|federbein|feder|fahrwerk/i, name: 'Stoßdämpfer oder Federn erneuern', was: 'Stoßdämpfer oder Federn' },
  { id: 'lenkung', teil: /querlenker|spurstange|traggelenk|koppelstange/i, arbeit: /lenker|spurstange|traggelenk|koppelstange|achse/i, name: 'Achs- oder Lenkungsteile erneuern', was: 'Achs- oder Lenkungsteile' },
  { id: 'radlager', teil: /radlager/i, arbeit: /radlager/i, name: 'Radlager erneuern', was: 'Radlager' },
  { id: 'kupplung', teil: /(^|[^r])kupplung/i, arbeit: /kupplung/i, name: 'Kupplung erneuern', was: 'Kupplung' },
  { id: 'auspuff', teil: /auspuff|schalldämpfer|katalysator|partikelfilter/i, arbeit: /auspuff|abgas|schalldämpfer|katalysator|partikelfilter/i, name: 'Abgasanlage instand setzen', was: 'Abgasteile' },
  { id: 'strom', teil: /lichtmaschine|generator|anlasser/i, arbeit: /lichtmaschine|generator|anlasser/i, name: 'Lichtmaschine oder Anlasser tauschen', was: 'Lichtmaschine oder Anlasser' },
  { id: 'kerzen', teil: /(zünd|glüh)kerze/i, arbeit: /kerze/i, name: 'Zünd- oder Glühkerzen erneuern', was: 'Kerzen' },
]
const ACHSE = /querlenker|spurstange|traggelenk|sto(ß|ss)dämpfer|federbein|fahrwerksfeder/i

/** Passender Eintrag aus dem Artikelstamm: erst die Nummer, dann der Name; bei mehreren der kürzeste Name */
export function stammFinden(artikel, { nummer, name }) {
  const l = (artikel || []).filter((a) => a.aktiv !== false && ['arbeit', 'gebuehr', 'fremdleistung'].includes(a.kategorie))
  const kurz = (x) => [...x].sort((a, b) => a.bezeichnung.length - b.bezeichnung.length || String(a.artikelnr).localeCompare(String(b.artikelnr)))[0] || null
  return (nummer && kurz(l.filter((a) => nummer.test(a.artikelnr || '')))) || (name && kurz(l.filter((a) => name.test(a.bezeichnung || '')))) || null
}

/**
 * pos: Positionen mit artikel(kategorie) · artikel: Arbeiten und Gebühren aus dem Stamm · auftragPos: nur bei Rechnungen, was im Auftrag steht
 * → [{ id, name, grund, menge, einheit, artikel, preis, vor, deckt, vorlage }]   preis null = im Stamm nachsehen, vor = gleich angehakt
 */
export function arbeitsVorschlaege(pos = [], { artikel = [], zeitMinuten = 0, stundensatz = null, auftragPos = [] } = {}) {
  const l = [], da = pos.filter((p) => Number(p.menge) > 0)
  const teile = da.filter((p) => positionsArt(p) === 'teil' && !inklusive(p)), rest = da.filter((p) => !teile.includes(p))
  const hat = (re) => rest.some((p) => re.test(txt(p)))
  const nachZeit = rest.some((p) => positionsArt(p) === 'zeit')   // Arbeit wird nach Stunden berechnet: dann steckt der Einbau darin
  const satz = Number(stundensatz) > 0 ? Number(stundensatz) : 0
  const ausStamm = (id, such, grund, mehr) => { const a = stammFinden(artikel, such); l.push({ id, name: a?.bezeichnung || mehr.name, grund, menge: 1, einheit: a?.einheit || 'pausch.', artikel: a, preis: a ? null : 0, vor: false, ...mehr, ...(a ? { name: a.bezeichnung, einheit: a.einheit } : {}) }) }
  const stunde = (id, name, grund) => l.push({ id, name, grund, menge: 1, einheit: 'Std', artikel: null, preis: satz, vor: false, zeit: true, deckt: /Nur Teile/ })

  // Steht im Auftrag, fehlt auf der Rechnung
  if (auftragPos.length) {
    const schluessel = (p) => p.artikel_id || txt(p).trim().toLowerCase(), summe = new Map()
    for (const p of pos) summe.set(schluessel(p), (summe.get(schluessel(p)) || 0) + Number(p.menge))
    for (const p of auftragPos) {
      const k = schluessel(p), schon = Math.max(0, summe.get(k) || 0), fehlt = Math.round((Number(p.menge) - schon) * 1000) / 1000
      summe.set(k, schon - Number(p.menge))
      if (fehlt > 0 && p.einzelpreis_netto != null) l.push({ id: `auftrag-${p.id}`, name: txt(p), grund: 'Steht im Auftrag, aber nicht auf der Rechnung', menge: fehlt, einheit: p.einheit, artikel: null, preis: Number(p.einzelpreis_netto), rabatt: Number(p.rabatt_prozent || 0), vor: false, vorlage: p })
    }
  }
  if (!da.length) return l
  const ausAuftrag = (re) => l.some((v) => v.vorlage && re.test(v.name))   // fehlt nur, weil es noch aus dem Auftrag kommt

  // Gestoppte Zeit, aber keine Arbeit berechnet
  const arbeitNetto = rest.filter((p) => kat(p) === 'arbeit' || positionsArt(p) === 'zeit' || positionsArt(p) === 'paket').reduce((s, p) => s + positionNetto(p), 0)
  const nurZeit = zeitMinuten >= 30 && arbeitNetto === 0 && !nachZeit
  if (nurZeit) l.push({ id: 'zeit', name: 'Arbeitszeit', grund: `${Math.floor(zeitMinuten / 60)}:${String(Math.round(zeitMinuten % 60)).padStart(2, '0')} Std. gestoppt, aber nicht berechnet`, menge: Math.ceil(zeitMinuten / 15) / 4, einheit: 'Std', artikel: null, preis: satz, vor: true, deckt: /Arbeitszeit gestoppt|Nur Teile/ })

  if (!nachZeit && !nurZeit) for (const r of EINBAU) {
    const t = teile.find((p) => r.teil.test(txt(p)))
    if (!t || hat(r.arbeit) || ausAuftrag(r.arbeit)) continue
    const a = stammFinden(artikel, { name: new RegExp(`(${r.arbeit.source}).*(erneuer|wechsel|einbau|tausch|ersetz)`, 'i') })
    if (a) l.push({ id: r.id, name: a.bezeichnung, grund: `${r.was} ohne Arbeit`, menge: 1, einheit: a.einheit, artikel: a, preis: null, vor: false, deckt: /Nur Teile/ })
    else stunde(r.id, r.name, `${r.was} ohne Arbeit`)
  }

  // Öl: Wechsel und Entsorgung
  const oel = da.filter((p) => kat(p) === 'oel').reduce((s, p) => s + Number(p.menge), 0)
  if (oel >= 2) {
    if (teile.some((p) => kat(p) === 'oel') && !nachZeit && !nurZeit && !hat(/öl(wechsel|service)|inspektion|wartung|service/i) && !ausAuftrag(/ölwechsel|inspektion/i)) {
      const a = stammFinden(artikel, { name: /ölwechsel/i })
      if (a) l.push({ id: 'oelwechsel', name: a.bezeichnung, grund: 'Öl ohne Ölwechsel', menge: 1, einheit: a.einheit, artikel: a, preis: null, vor: false })
      else stunde('oelwechsel', 'Ölwechsel durchführen', 'Öl ohne Ölwechsel')
    }
    if (!da.some((p) => /altöl|altoel/i.test(txt(p)) || /ALTOEL/i.test(p.artikel?.artikelnr || '')) && !ausAuftrag(/altöl/i)) ausStamm('altoel', { nummer: /ALTOEL|ALTÖL/i, name: /altöl/i }, 'Öl ohne Altöl-Entsorgung', { name: 'Altöl-Entsorgung', vor: true, deckt: /Altöl-Entsorgung/ })
  }

  // Reifen: je Reifen montieren und entsorgen
  const reifen = da.filter((p) => kat(p) === 'reifen').reduce((s, p) => s + Number(p.menge), 0)
  if (reifen > 0) {
    if (!hat(/montage|montier|wuchten/i) && !nachZeit && !ausAuftrag(/montage|wuchten/i)) ausStamm('montage', { nummer: /MONTAGE/i, name: /reifenmontage|montage.*wucht/i }, `${reifen} neue Reifen ohne Montage`, { name: 'Reifenmontage inkl. Wuchten je Rad', menge: reifen, einheit: 'Stk', vor: true, deckt: /ohne Montage/ })
    if (!da.some((p) => /altreifen|entsorg.*reifen|reifen.*entsorg/i.test(txt(p))) && !ausAuftrag(/altreifen/i)) ausStamm('altreifen', { nummer: /ALTREIFEN/i, name: /altreifen/i }, 'Nimmt der Kunde die alten Reifen nicht mit?', { name: 'Altreifen-Entsorgung je Reifen', menge: reifen, einheit: 'Stk', deckt: /Altreifen-Entsorgung/ })
  }

  // Nach Arbeiten am Fahrwerk
  if (teile.some((p) => ACHSE.test(txt(p))) && !hat(/vermess|spur einstell/i) && !ausAuftrag(/vermess/i)) ausStamm('vermessen', { nummer: /VERMESS/i, name: /vermess/i }, 'Nach Arbeiten an Lenkung oder Fahrwerk meist nötig', { name: 'Achsvermessung' })
  return l
}

/** Vorschläge → neue Zeilen. preise: Map(artikel.id → Verkaufspreis) */
export function zeilenAus(vorschlaege, { ab = 1, preise = new Map(), ust = 19 } = {}) {
  return vorschlaege.map((v, i) => {
    const w = v.vorlage, a = v.artikel
    return { pos: ab + i, artikel_id: a?.id ?? w?.artikel_id ?? null, bezeichnung: v.name, menge: v.menge, einheit: v.einheit,
      einzelpreis_netto: a ? Number(preise.get(a.id) ?? 0) : v.preis, rabatt_prozent: v.rabatt || 0, ek_netto: a ? a.ek_netto ?? null : w?.ek_netto ?? null,
      ust_satz: Number(w?.ust_satz ?? a?.ust_satz ?? ust), ...(w?.ust_art ? { ust_art: w.ust_art } : {}) }
  })
}
