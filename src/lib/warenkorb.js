import { deZahl, leseTabelle } from './datenuebernahme.js'

/** Warenkorb eines Teile-Shops lesen: kopierte Tabelle oder CSV. Kein Händlerformat wird vorausgesetzt. */
export const SPALTEN = [
  { key: 'bestellnr', label: 'Bestellnummer Händler', syn: ['wmnr', 'wmnummer', 'bestellnr', 'bestellnummer', 'artikelnr', 'artikelnummer', 'artnr', 'haendlernr', 'katalognr', 'teilenr', 'teilenummer'] },
  { key: 'herstellernr', label: 'Herstellernummer', syn: ['herstellernr', 'herstellernummer', 'herstellerartikelnr', 'herstellerartikelnummer', 'oenummer'] },
  { key: 'hersteller', label: 'Hersteller', syn: ['hersteller', 'marke', 'einspeiser'] },
  { key: 'ean', label: 'EAN', syn: ['ean', 'gtin', 'barcode'] },
  { key: 'bezeichnung', label: 'Bezeichnung', syn: ['bezeichnung', 'artikelbezeichnung', 'artikel', 'beschreibung', 'artikelname', 'produkt', 'name'] },
  { key: 'menge', label: 'Menge', syn: ['menge', 'anzahl', 'stueck', 'stk', 'qty', 'bestellmenge'] },
  { key: 'einheit', label: 'Einheit', syn: ['einheit', 'me', 'mengeneinheit'] },
  { key: 'ek_netto', label: 'EK netto je Stück', syn: ['eknetto', 'ek', 'einkaufspreis', 'ihrpreis', 'nettopreis', 'einzelpreis', 'einzelpreisnetto', 'stueckpreis', 'preis', 'preisnetto', 'epreis'] },
  { key: 'gesamt', label: 'EK gesamt netto', syn: ['gesamt', 'gesamtpreis', 'gesamtnetto', 'summe', 'positionswert', 'betrag', 'gesamtpreisnetto', 'zeilensumme'] },
  { key: 'vk_netto', label: 'VK netto je Stück', syn: ['vk', 'vknetto', 'verkaufspreis', 'verkaufspreisnetto'] },
]
const norm = (s) => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/€|eur\b/g, '').replace(/[^a-z0-9]/g, '')

export function spaltenErkennen(kopf) {
  const n = kopf.map(norm), belegt = new Set(), aus = {}
  for (const s of SPALTEN) for (const w of s.syn) {
    const i = n.findIndex((h, j) => h === w && !belegt.has(j))
    if (i >= 0) { aus[s.key] = i; belegt.add(i); break }
  }
  // WM zeigt „WM-Nr.“ und „Art-Nr.“ nebeneinander: dann ist Art-Nr. die Nummer des Herstellers
  if (/^wmn/.test(n[aus.bestellnr]) && aus.herstellernr == null) {
    const i = n.findIndex((h, j) => !belegt.has(j) && ['artnr', 'artikelnr', 'artikelnummer'].includes(h))
    if (i >= 0) aus.herstellernr = i
  }
  return aus
}

/** Text aus der Zwischenablage oder Datei-Bytes → { kopf, zeilen, sp } */
export function warenkorbLesen(quelle) {
  let bytes = quelle
  if (typeof quelle === 'string') {
    // Aus Webseiten kopierte Tabellen sind mit Tabulator getrennt
    const text = quelle.includes('\t') ? quelle.split(/\r?\n/).map((z) => z.split('\t').map((f) => `"${f.trim().replace(/^"(.*)"$/, '$1').replace(/"/g, '""')}"`).join(';')).join('\n') : quelle
    bytes = new TextEncoder().encode(text)
  }
  const t = leseTabelle(bytes)
  const sp = spaltenErkennen(t.kopf)
  if (Object.keys(sp).length >= 2) return { ...t, sp }
  // Keine Überschriften: erste Zeile gehört zu den Daten, Spalten wählt der Mensch
  return { kopf: t.kopf.map((_, i) => `Spalte ${i + 1}`), zeilen: [t.kopf, ...t.zeilen], sp: {} }
}

/** Ausgelesenes PDF/Bildschirmfoto (Edge Function „lieferschein-lesen“) → gleiche Form wie eine Tabelle. Unbekannte Werte bleiben leer. */
export function warenkorbAusBeleg(daten) {
  const felder = ['artikelnr', 'herstellernr', 'ean', 'bezeichnung', 'menge', 'einheit', 'ek_netto']
  const liste = Array.isArray(daten?.positionen) ? daten.positionen.filter((p) => p && typeof p === 'object') : []
  if (!liste.length) throw new Error('Keine Teile erkannt. Bitte ein schärferes Bild nehmen oder die Tabelle kopieren.')
  const text = (v) => (typeof v === 'number' ? String(r4(v)).replace('.', ',') : String(v ?? '').trim())
  return {
    kopf: ['Artikelnummer', 'Herstellernummer', 'EAN', 'Bezeichnung', 'Menge', 'Einheit', 'EK netto'],
    zeilen: liste.map((p) => felder.map((f) => text(p[f]))),
    sp: { bestellnr: 0, herstellernr: 1, ean: 2, bezeichnung: 3, menge: 4, einheit: 5, ek_netto: 6 },
  }
}

const r4 = (x) => Math.round(x * 10000) / 10000
// Nur reine Summenzeilen weglassen – „Summenrad“ oder „Versandkosten“ bleiben sichtbar
const SUMME = /^(gesamt|gesamtsumme|gesamtbetrag|summe|zwischensumme|nettosumme|bruttosumme|netto|brutto|(zzgl\.?\s*)?(mwst|ust)\.?)(\s+(netto|brutto|eur))?[\s\d%:.,€]*$/i
const VERSAND = /^(versand(kosten)?|fracht(kosten)?|lieferkosten)\b/i
const mehrdeutig = (s) => /^\s*\d{1,3}\.\d{3}\s*(€|eur|stk|x|st)?\.?\s*$/i.test(s)   // 1.000 = tausend oder eins?

/** Tabelle + Spaltenwahl → Positionen; jede mit `fehler` (nicht übernehmbar) oder `warnung` */
export function warenkorbPositionen({ zeilen }, sp) {
  const f = (z, k) => (sp[k] == null || sp[k] < 0 ? '' : String(z[sp[k]] ?? '').trim())
  return zeilen.filter((z) => !SUMME.test(z.find((x) => x.trim()) || '')).map((z) => {
    const menge = sp.menge == null || sp.menge < 0 ? 1 : deZahl(f(z, 'menge').replace(/\s*(stk|stück|x|st|l|satz)\.?$/i, ''))
    const gesamt = deZahl(f(z, 'gesamt'))
    let ek = deZahl(f(z, 'ek_netto')), warnung = null
    if (ek == null && gesamt != null && menge > 0) ek = r4(gesamt / menge)
    else if (ek != null && gesamt != null && menge > 0 && Math.abs(ek * menge - gesamt) > 0.02 + menge * 0.005) warnung = 'Menge × Preis ergibt nicht die Gesamtsumme'
    const p = { bestellnr: f(z, 'bestellnr'), herstellernr: f(z, 'herstellernr'), hersteller: f(z, 'hersteller'), ean: f(z, 'ean'), bezeichnung: f(z, 'bezeichnung'), einheit: f(z, 'einheit'), menge, ek_netto: ek, vk_netto: deZahl(f(z, 'vk_netto')) }
    const fehler = !(menge > 0) ? 'Menge fehlt' : ek == null || ek < 0 ? 'Preis fehlt' : !p.bezeichnung && !p.bestellnr && !p.herstellernr ? 'Bezeichnung fehlt' : VERSAND.test(z.find((x) => x.trim()) || '') || VERSAND.test(p.bezeichnung) ? 'Versandkosten, kein Teil' : null
    if (!warnung && gesamt == null && (mehrdeutig(f(z, 'menge')) || mehrdeutig(f(z, 'ek_netto')))) warnung = 'Punkt in der Zahl: bitte Menge und Preis prüfen'
    if (!warnung && ek === 0) warnung = 'Preis ist 0 €'
    if (!p.bezeichnung) p.bezeichnung = p.bestellnr || p.herstellernr
    return { ...p, fehler, warnung }
  })
}
