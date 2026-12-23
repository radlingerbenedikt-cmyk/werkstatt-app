// Umsatzsteuer je Position: Sätze, besondere Steuerfälle, Altteilsteuer (reine Logik, testbar)
/**
 * Kaufmännisch auf Cent, gleich wie die Datenbank. Der Computer rechnet binär: 1479,09 × 5 × 10 % ist für ihn
 * 739,54499999999996 statt 739,545. Auf 15 Stellen gelesen steht der gemeinte Wert da, erst dann wird gerundet.
 */
export const round2 = (x) => Math.sign(x) * Math.round(Number((Math.abs(x) * 100).toPrecision(15))) / 100

/** Warum keine Umsatzsteuer? kat/code = Kennzeichen in der E-Rechnung (EN 16931 / VATEX) */
export const UST_ARTEN = {
  ig: { label: 'EU-Lieferung steuerfrei', hinweis: 'Steuerfreie innergemeinschaftliche Lieferung (§ 4 Nr. 1b UStG).', kat: 'K', code: 'VATEX-EU-IC' },
  rc: { label: 'Reverse Charge', hinweis: 'Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge).', kat: 'AE', code: 'VATEX-EU-AE' },
  ausfuhr: { label: 'Ausfuhr steuerfrei', hinweis: 'Steuerfreie Ausfuhrlieferung (§ 4 Nr. 1a UStG).', kat: 'G', code: 'VATEX-EU-G' },
  diff: { label: 'Differenzbesteuert', hinweis: 'Gebrauchtgegenstände/Sonderregelung (Differenzbesteuerung, § 25a UStG).', kat: 'E', code: 'VATEX-EU-F' },
  durchlaufend: { label: 'Durchlaufender Posten', hinweis: 'Durchlaufender Posten: im Namen und für Rechnung des Kunden verauslagt (§ 10 Abs. 1 UStG).', kat: 'E', code: null },
}

export const ustSaetze = (firma) => {
  const s = (Array.isArray(firma?.ust_saetze) ? firma.ust_saetze : [19, 7, 0]).map(Number).filter((x) => Number.isFinite(x))
  return [...new Set([...s, Number(firma?.standard_ust ?? 19), 0])].sort((a, b) => b - a)
}

/** „19; 7; 0“ aus den Einstellungen lesen */
export function saetzeLesen(text) {
  const l = String(text ?? '').split(/[;\n]|,\s+|\s+/).map((x) => x.replace('%', '').trim()).filter(Boolean).map((x) => Number(x.replace(',', '.')))
  if (!l.length || l.some((x) => !Number.isFinite(x) || x < 0 || x > 50)) throw new Error('Steuersätze bitte als Zahlen mit Strichpunkt eingeben, z. B. 19; 7; 0')
  return [...new Set(l)].sort((a, b) => b - a)
}

/** Zeilenbetrag in ganzen Zahlen gerechnet (Menge 3, Preis 4, Rabatt 2 Stellen wie in der Datenbank), also immer derselbe Cent */
export const positionNetto = (p) => {
  if (p.betrag_netto != null) return Number(p.betrag_netto)
  const teile = [Math.round(Number(p.menge) * 1000), Math.round(Number(p.einzelpreis_netto) * 10000), 10000 - Math.round(Number(p.rabatt_prozent || 0) * 100)]
  if (!teile.every(Number.isSafeInteger)) return NaN   // unlesbare Eingabe
  const n = teile.reduce((x, y) => x * BigInt(y), 1n), halb = 500000000n
  return Number((n < 0n ? n - halb : n + halb) / 1000000000n) / 100
}

/** Pauschaler Altteilwert: 10 % des Austauschpreises (Abschn. 10.5 Abs. 3 UStAE) */
export const altteilPauschal = (p) => round2(positionNetto(p) * 0.1)

/** Summen je Steuersatz und Steuerfall – gleich gerechnet wie rechnung_festschreiben() */
export function steuerGruppen(positionen, { klein = false, standard = 19 } = {}) {
  const m = new Map()
  for (const p of positionen) {
    const satz = klein ? 0 : Number(p.ust_satz ?? standard)
    const art = klein ? null : p.ust_art || null
    const k = `${satz}|${art || ''}`
    const g = m.get(k) || { satz, art, netto: 0, altteil: 0 }
    g.netto = round2(g.netto + positionNetto(p))
    g.altteil = round2(g.altteil + (klein ? 0 : Number(p.altteil_netto || 0)))
    m.set(k, g)
  }
  return [...m.values()].map((g) => ({ ...g, ust: round2(((g.netto + g.altteil) * g.satz) / 100) }))
    .sort((a, b) => a.satz - b.satz || (a.art || '').localeCompare(b.art || ''))
}

export function summen(positionen, opt) {
  const gruppen = steuerGruppen(positionen, opt)
  const netto = round2(gruppen.reduce((s, g) => s + g.netto, 0)), ust = round2(gruppen.reduce((s, g) => s + g.ust, 0))
  return { gruppen, netto, ust, brutto: round2(netto + ust) }
}

/** Zeilen für die Anzeige: Altteilsteuer getrennt ausgewiesen */
export function steuerZeilen(gruppen) {
  return gruppen.flatMap((g) => {
    if (g.art) return [{ satz: 0, art: g.art, basis: g.netto, ust: 0 }]
    if (!g.altteil) return [{ satz: g.satz, basis: g.netto, ust: g.ust }]
    const ohne = round2((g.netto * g.satz) / 100)
    return [{ satz: g.satz, basis: g.netto, ust: ohne }, { satz: g.satz, altteil: true, basis: g.altteil, ust: round2(g.ust - ohne) }]
  })
}
export const ustHinweise = (gruppen) => [...new Set(gruppen.map((g) => g.art).filter(Boolean))].map((a) => UST_ARTEN[a].hinweis)
