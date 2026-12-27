/**
 * Datenübernahme aus anderen Programmen (Centro Faktura, RepDoc, Excel-Listen …) per CSV.
 * Reine Logik ohne Datenbank – damit testbar.
 */
import { csvZeilen, dekodiere } from './csv.js'

/* ---------- Zielfelder und Spaltennamen, die wir automatisch erkennen ---------- */
const S = (...x) => x
export const FELDER = {
  kunde: [
    { key: 'alt_nr', label: 'Kundennummer (alt)', syn: S('kundennummer', 'kundennr', 'kdnr', 'kundenid', 'nr', 'nummer', 'debitor', 'debitorennummer', 'kunde') },
    { key: 'anrede', label: 'Anrede', syn: S('anrede') },
    { key: 'vorname', label: 'Vorname', syn: S('vorname') },
    { key: 'nachname', label: 'Nachname', syn: S('nachname', 'familienname', 'zuname') },
    { key: 'firmenname', label: 'Firma', syn: S('firma', 'firmenname', 'firmierung', 'unternehmen', 'name2', 'zusatz') },
    { key: 'name', label: 'Name (komplett, wird aufgeteilt)', syn: S('name', 'kundenname', 'name1', 'bezeichnung', 'kundenbezeichnung') },
    { key: 'strasse', label: 'Straße + Nr.', syn: S('strasse', 'straße', 'strassehausnr', 'straßehausnummer', 'adresse', 'anschrift') },
    { key: 'hausnr', label: 'Hausnummer (falls eigene Spalte)', syn: S('hausnummer', 'hausnr', 'nr.') },
    { key: 'plz', label: 'PLZ', syn: S('plz', 'postleitzahl') },
    { key: 'ort', label: 'Ort', syn: S('ort', 'stadt', 'wohnort') },
    { key: 'plz_ort', label: 'PLZ + Ort (eine Spalte)', syn: S('plzort') },
    { key: 'telefon', label: 'Telefon', syn: S('telefon', 'tel', 'telefonnummer', 'festnetz', 'telefon1', 'telprivat', 'telefonprivat') },
    { key: 'mobil', label: 'Mobil', syn: S('mobil', 'handy', 'mobilnummer', 'mobiltelefon', 'telefon2') },
    { key: 'email', label: 'E-Mail', syn: S('email', 'e-mail', 'mail', 'emailadresse') },
    { key: 'ust_id', label: 'USt-IdNr.', syn: S('ustid', 'ustidnr', 'umsatzsteuerid', 'ustidentnr', 'vatid') },
    { key: 'notiz', label: 'Notiz / Bemerkung', syn: S('notiz', 'bemerkung', 'bemerkungen', 'info', 'kommentar', 'memo') },
  ],
  fahrzeug: [
    { key: 'kunde_ref', label: 'Kunde (alte Kundennr. oder Name)', syn: S('kundennummer', 'kundennr', 'kdnr', 'kunde', 'halter', 'besitzer', 'eigentuemer') },
    { key: 'kennzeichen', label: 'Kennzeichen', syn: S('kennzeichen', 'amtlkennzeichen', 'amtlicheskennzeichen', 'kfzkennzeichen', 'kz') },
    { key: 'fin', label: 'FIN', syn: S('fin', 'fahrgestellnummer', 'fahrgestellnr', 'vin', 'fzgident', 'fahrzeugidentnr', 'fahrzeugidentifikationsnummer') },
    { key: 'hsn', label: 'HSN', syn: S('hsn', 'herstellerschluesselnummer', 'herstellerschlüsselnummer', 'kbanr1', '21') },
    { key: 'tsn', label: 'TSN', syn: S('tsn', 'typschluesselnummer', 'typschlüsselnummer', 'kbanr2', '22') },
    { key: 'hsn_tsn', label: 'HSN/TSN (eine Spalte)', syn: S('hsntsn', 'kbanummer', 'kbanr', 'schluesselnummer', 'schlüsselnummer') },
    { key: 'marke', label: 'Marke', syn: S('marke', 'hersteller', 'fabrikat') },
    { key: 'modell', label: 'Modell', syn: S('modell', 'typ', 'fahrzeugtyp', 'handelsbezeichnung', 'fahrzeug') },
    { key: 'motorcode', label: 'Motorcode', syn: S('motorcode', 'motorkennbuchstaben', 'mkb', 'motor') },
    { key: 'erstzulassung', label: 'Erstzulassung', syn: S('erstzulassung', 'ez', 'zulassung', 'datumerstzulassung') },
    { key: 'naechste_hu', label: 'Nächste HU', syn: S('naechstehu', 'nächstehu', 'hu', 'tuev', 'tüv', 'hufaellig', 'hufällig', 'hutermin') },
    { key: 'km_stand', label: 'km-Stand', syn: S('kmstand', 'km', 'kilometerstand', 'laufleistung', 'tachostand') },
  ],
  artikel: [
    { key: 'artikelnr', label: 'Artikelnummer *', syn: S('artikelnummer', 'artikelnr', 'artnr', 'nummer', 'nr', 'sku', 'teilenummer') },
    { key: 'bezeichnung', label: 'Bezeichnung *', syn: S('bezeichnung', 'artikelbezeichnung', 'artikel', 'beschreibung', 'name', 'text', 'kurztext') },
    { key: 'hersteller', label: 'Hersteller', syn: S('hersteller', 'marke', 'fabrikat') },
    { key: 'herstellernr', label: 'Hersteller-Nr.', syn: S('herstellernummer', 'herstellernr', 'oenummer', 'oenr', 'originalnummer', 'refnr') },
    { key: 'ean', label: 'EAN', syn: S('ean', 'gtin', 'barcode', 'eancode') },
    { key: 'einheit', label: 'Einheit', syn: S('einheit', 'me', 'mengeneinheit') },
    { key: 'ek_netto', label: 'EK netto', syn: S('ek', 'eknetto', 'einkaufspreis', 'einkaufspreisnetto', 'ekpreis') },
    { key: 'vk_netto', label: 'VK netto', syn: S('vk', 'vknetto', 'verkaufspreis', 'verkaufspreisnetto', 'vkpreis', 'preis', 'nettopreis') },
    { key: 'vk_brutto', label: 'VK brutto (wird umgerechnet)', syn: S('vkbrutto', 'bruttopreis', 'verkaufspreisbrutto', 'preisbrutto') },
    { key: 'ust_satz', label: 'USt-Satz', syn: S('ust', 'mwst', 'steuersatz', 'ustsatz', 'mwstsatz') },
    { key: 'lagerplatz', label: 'Lagerplatz', syn: S('lagerplatz', 'lagerort', 'platz', 'regal', 'fach') },
    { key: 'bestand', label: 'Bestand (Anfangsbestand)', syn: S('bestand', 'lagerbestand', 'menge', 'istbestand', 'anzahl') },
    { key: 'mindestbestand', label: 'Mindestbestand', syn: S('mindestbestand', 'meldebestand', 'minbestand', 'minimum') },
    { key: 'kategorie', label: 'Kategorie / Warengruppe', syn: S('kategorie', 'warengruppe', 'gruppe', 'artikelgruppe') },
  ],
}

const norm = (s) => String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '')

/** Datei → Kopfzeile + Datenzeilen. Kopfzeile = erste Zeile mit mindestens 2 gefüllten Feldern */
export function leseTabelle(bytes) {
  const text = dekodiere(bytes)
  if (text.trimStart().startsWith('PK')) throw new Error('Das ist eine Excel-Datei (.xlsx). Bitte in Excel „Speichern unter“ → „CSV (Trennzeichen-getrennt)“ wählen und die CSV hochladen.')
  const zeilen = csvZeilen(text)
  const k = zeilen.findIndex((z) => z.filter((f) => f.trim()).length >= 2)
  if (k < 0) throw new Error('Keine Tabelle in der Datei gefunden.')
  const kopf = zeilen[k].map((s) => s.trim())
  const daten = zeilen.slice(k + 1).filter((z) => z.some((f) => f.trim()))
  return { kopf, zeilen: daten.map((z) => kopf.map((_, i) => (z[i] ?? '').trim())) }
}

/** Ordnet die Spalten automatisch zu: { feldKey: spaltenIndex } */
export function autoZuordnung(kopf, typen) {
  const out = {}
  const belegt = new Set()
  const n = kopf.map(norm)
  for (const typ of typen) {
    for (const f of FELDER[typ]) {
      if (out[f.key] !== undefined) continue
      let i = n.findIndex((h, j) => !belegt.has(j) && (f.syn.map(norm).includes(h) || norm(f.label) === h))
      if (i < 0) i = n.findIndex((h, j) => !belegt.has(j) && h.length > 3 && f.syn.map(norm).some((s) => s.length > 3 && h.startsWith(s)))
      if (i >= 0) { out[f.key] = i; belegt.add(i) }
    }
  }
  // Steht der Vorname in einer eigenen Spalte, ist „Name“ der Nachname und darf nicht zerlegt werden
  if (out.name !== undefined && out.vorname !== undefined && out.nachname === undefined) { out.nachname = out.name; delete out.name }
  return out
}

/* ---------- Umwandlung ---------- */
export function deZahl(s) {
  let t = String(s ?? '').replace(/[€%\s]/g, '').replace(/EUR/i, '')
  if (!t) return null
  if (/,\d{1,4}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  else t = t.replace(/,/g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function deDatum(s) {
  const t = String(s ?? '').trim()
  if (!t) return null
  let m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/)
  if (m) {
    const j = m[3].length === 2 ? (Number(m[3]) > 50 ? '19' : '20') + m[3] : m[3]
    return `${j}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = t.match(/^(\d{1,2})[./](\d{2}|\d{4})$/) // HU als Monat/Jahr: 05/27, 05.2027
  if (m) {
    const j = m[2].length === 2 ? '20' + m[2] : m[2]
    return `${j}-${m[1].padStart(2, '0')}-01`
  }
  return null
}

const FIRMA = /\b(gmbh|ug|ag|kg|ohg|gbr|e\.?\s?k\.?|e\.?\s?v\.?|mbh|co\.|ltd|inc|autohaus|werkstatt|bäckerei|baeckerei|metzgerei|transport|bau|service|handel)\b/i

/** „Müller, Hans“ / „Hans Müller“ / „Müller GmbH“ → Teile */
export function teileName(name) {
  const t = String(name || '').trim().replace(/\s+/g, ' ')
  if (!t) return {}
  if (FIRMA.test(t)) return { firmenname: t }
  if (t.includes(',')) {
    const [n, v] = t.split(',').map((x) => x.trim())
    return { nachname: n, vorname: v || null }
  }
  const w = t.split(' ')
  const anrede = /^(herr|frau|hr\.?|fr\.?)$/i.test(w[0]) ? w.shift() : null
  if (w.length === 1) return { nachname: w[0], anrede }
  return { vorname: w.slice(0, -1).join(' '), nachname: w[w.length - 1], anrede }
}

const katRaten = (bez, kat) => {
  const t = `${bez} ${kat}`.toLowerCase()
  if (/arbeit|lohn|stunde|aw\b/.test(t)) return 'arbeit'
  if (/fremdleist|tüv|tuev|\bhu\b|\bau\b|dekra|gtü|gtue/.test(t)) return 'fremdleistung'
  if (/entsorg|gebühr|gebuehr|pfand|pauschal/.test(t)) return 'gebuehr'
  if (/reifen|\d{3}\/\d{2}\s?z?r\s?\d{2}/.test(t)) return 'reifen'
  if (/filter|dichtung|schraube/.test(t)) return 'teil'
  if (/öl|oel|\b\dw-?\d{2}\b|motoroel|motoröl/.test(t)) return 'oel'
  return 'teil'
}

const EINHEITEN = { stk: 'Stk', st: 'Stk', 'stück': 'Stk', stueck: 'Stk', l: 'L', ltr: 'L', liter: 'L', std: 'Std', h: 'Std', stunde: 'Std', satz: 'Satz', paar: 'Paar', kg: 'kg', m: 'm', pauschal: 'pausch.', psch: 'pausch.', 'pausch.': 'pausch.' }

/**
 * Eine Zeile → Datensätze. Liefert { kunde?, fahrzeug?, artikel?, bestand?, fehler:[], hinweise:[] }
 */
export function wandleZeile(z, zu, typen) {
  const g = (k) => (zu[k] !== undefined && zu[k] !== '' ? String(z[zu[k]] ?? '').trim() : '')
  const out = { fehler: [], hinweise: [] }

  if (typen.includes('kunde')) {
    const k = {
      alt_nr: g('alt_nr') || null, anrede: g('anrede') || null, vorname: g('vorname') || null, nachname: g('nachname') || null,
      firmenname: g('firmenname') || null, strasse: g('strasse') || null, plz: g('plz') || null, ort: g('ort') || null,
      telefon: g('telefon') || null, mobil: g('mobil') || null, email: g('email')?.toLowerCase() || null,
      ust_id: g('ust_id')?.replace(/\s/g, '').toUpperCase() || null, notiz: g('notiz') || null,
    }
    if (g('name') && k.vorname && !k.nachname) FIRMA.test(g('name')) ? (k.firmenname ||= g('name')) : (k.nachname = g('name'))
    if (g('name') && !k.nachname && !k.firmenname) Object.assign(k, Object.fromEntries(Object.entries(teileName(g('name'))).filter(([, v]) => v)))
    if (k.nachname && !k.firmenname && FIRMA.test(k.nachname)) { k.firmenname = k.nachname; k.nachname = null }
    if (g('hausnr') && k.strasse && !/\d/.test(k.strasse)) k.strasse = `${k.strasse} ${g('hausnr')}`
    if (g('plz_ort') && !k.plz) {
      const m = g('plz_ort').match(/^(?:D-)?(\d{4,5})\s+(.+)$/)
      if (m) { k.plz = m[1]; k.ort = m[2] } else k.ort = g('plz_ort')
    }
    if (k.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k.email)) { out.hinweise.push(`E-Mail „${k.email}“ ungültig – weggelassen`); k.email = null }
    if (!k.nachname && !k.firmenname) out.fehler.push('Kein Name')
    k.typ = k.firmenname ? 'gewerbe' : 'privat'
    out.kunde = k
  }

  if (typen.includes('fahrzeug')) {
    let hsn = g('hsn')
    let tsn = g('tsn')
    if (g('hsn_tsn') && !hsn) {
      const m = g('hsn_tsn').replace(/\s/g, '').match(/^(\d{4})[/\-]?([A-Z0-9]{3})/i)
      if (m) { hsn = m[1]; tsn = m[2].toUpperCase() }
    }
    let fin = g('fin').toUpperCase().replace(/[\s-]/g, '') || null
    if (fin && fin.length !== 17) { out.hinweise.push(`FIN „${fin}“ hat nicht 17 Zeichen – weggelassen`); fin = null }
    const f = {
      kennzeichen: g('kennzeichen').toUpperCase().replace(/\s+/g, ' ') || null, fin,
      hsn: /^\d{4}$/.test(hsn) ? hsn : null, tsn: /^[A-Z0-9]{3}$/i.test(tsn) ? tsn.toUpperCase() : null,
      marke: g('marke') || null, modell: g('modell') || null, motorcode: g('motorcode') || null,
      erstzulassung: deDatum(g('erstzulassung')), naechste_hu: deDatum(g('naechste_hu')),
      km_stand: deZahl(g('km_stand')) != null ? Math.round(deZahl(g('km_stand'))) : null,
    }
    if (g('erstzulassung') && !f.erstzulassung) out.hinweise.push(`Erstzulassung „${g('erstzulassung')}“ nicht erkannt`)
    const hatFahrzeug = f.kennzeichen || f.fin || f.marke || f.modell
    if (hatFahrzeug) {
      out.fahrzeug = f
      out.kunde_ref = g('kunde_ref') || null
    } else if (!typen.includes('kunde')) out.fehler.push('Weder Kennzeichen noch FIN noch Fahrzeug')
  }

  if (typen.includes('artikel')) {
    const ust = deZahl(g('ust_satz'))
    const ustSatz = ust === null ? 19 : ust < 1 ? Math.round(ust * 100) : ust
    let vk = deZahl(g('vk_netto'))
    if (vk === null && deZahl(g('vk_brutto')) !== null) vk = Math.round((deZahl(g('vk_brutto')) / (1 + ustSatz / 100)) * 10000) / 10000
    const einheitRoh = g('einheit').toLowerCase()
    const a = {
      artikelnr: g('artikelnr') || null, bezeichnung: g('bezeichnung') || null,
      hersteller: g('hersteller') || null, herstellernr: g('herstellernr') || null, ean: g('ean') || null,
      einheit: EINHEITEN[einheitRoh] || (einheitRoh ? g('einheit') : 'Stk'),
      ek_netto: deZahl(g('ek_netto')) ?? 0, vk_netto: vk, ust_satz: ustSatz >= 0 && ustSatz <= 50 ? ustSatz : 19,
      lagerplatz: g('lagerplatz') || null, mindestbestand: deZahl(g('mindestbestand')) ?? 0,
      kategorie: katRaten(g('bezeichnung'), g('kategorie')),
    }
    if (!a.artikelnr) out.fehler.push('Keine Artikelnummer')
    if (!a.bezeichnung) out.fehler.push('Keine Bezeichnung')
    out.artikel = a
    const b = deZahl(g('bestand'))
    if (b) out.bestand = b
  }
  return out
}

/** Schlüssel, um mehrere Zeilen desselben Kunden zusammenzufassen (eine Zeile je Fahrzeug) */
export function kundenSchluessel(k) {
  if (k.alt_nr) return 'nr:' + k.alt_nr
  if (k.email) return 'mail:' + k.email
  return 'name:' + norm(`${k.firmenname || ''}${k.nachname || ''}${k.vorname || ''}${k.plz || ''}`)
}
