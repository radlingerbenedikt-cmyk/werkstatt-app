/**
 * DATEV-Format (EXTF, Version 700) für den Import in DATEV Rechnungswesen.
 *  - Buchungsstapel (Kategorie 21, Formatversion 13)
 *  - Debitoren-Stammdaten (Kategorie 16, Formatversion 5)
 * Zeichensatz ANSI (Windows-1252), Trennzeichen Semikolon, Text in Anführungszeichen.
 * Grundlage: DATEV Developer Portal (DATEV-Format) und DATEV-Hilfe Dok.-Nr. 1003221.
 */

import { round2 } from './steuer.js'

/* ---------- Standardkonten ---------- */
export const STANDARDKONTEN = {
  '03': { erloes19: 8400, erloes7: 8300, erloes0: 8195, erloesIg: 8125, erloesRc: 8336, erloesAusfuhr: 8120, durchlaufend: 1590, bank: 1200, karte: 1360, kasse: 1000, wareneinkauf19: 3400, wareneinkauf7: 3300, wareneinkauf0: 3200 },
  '04': { erloes19: 4400, erloes7: 4300, erloes0: 4185, erloesIg: 4125, erloesRc: 4336, erloesAusfuhr: 4120, durchlaufend: 1370, bank: 1800, karte: 1460, kasse: 1600, wareneinkauf19: 5400, wareneinkauf7: 5300, wareneinkauf0: 5200 },
}
export const KONTO_BESCHRIFTUNG = {
  erloes19: 'Erlöse 19 % USt',
  erloes7: 'Erlöse 7 % USt',
  erloes0: 'Erlöse ohne USt (Kleinunternehmer)',
  erloesIg: 'Steuerfreie EU-Lieferungen',
  erloesRc: 'EU-Leistungen Reverse Charge',
  erloesAusfuhr: 'Steuerfreie Ausfuhr',
  durchlaufend: 'Durchlaufende Posten',
  altteil: 'Verrechnung Altteilwert (Tausch) – vom Steuerberater nennen lassen',
  bank: 'Bank',
  karte: 'Geldtransit (Kartenzahlungen)',
  kasse: 'Kasse',
  wareneinkauf19: 'Wareneingang 19 % Vorsteuer',
  wareneinkauf7: 'Wareneingang 7 % Vorsteuer',
  wareneinkauf0: 'Wareneingang ohne Vorsteuer',
}

const ERLOES_ART = { ig: 'erloesIg', rc: 'erloesRc', ausfuhr: 'erloesAusfuhr', durchlaufend: 'durchlaufend' }

export function konten(firma) {
  return { ...STANDARDKONTEN[firma.datev_kontenrahmen || '03'], ...(firma.datev_konten || {}) }
}

/** Personenkonten sind 1 Stelle länger als Sachkonten: bei 4 → Debitoren 10000…69999, Kreditoren 70000…99999 */
export function personenkontoBasis(firma) {
  return 10 ** Number(firma.datev_sachkontenlaenge || 4)
}
export function debitor(kunde, firma) {
  const basis = personenkontoBasis(firma)
  if (firma.datev_debitoren === 'sammel') return basis
  const nr = Number(String(kunde?.kundennr || '').replace(/\D/g, '')) || 0
  const konto = basis + nr
  if (konto >= basis * 7) throw new Error(`Kundennummer ${kunde.kundennr} passt nicht in den Debitorenbereich.`)
  return konto
}
export const kreditorSammel = (firma) => personenkontoBasis(firma) * 7

/* ---------- Formatierung ---------- */
const z2 = (n) => String(n).padStart(2, '0')
const teile = (iso) => { const [j, m, t] = String(iso).slice(0, 10).split('-'); return { j, m, t } }
export const ttmm = (iso) => { const d = teile(iso); return d.t + d.m }
export const ttmmjjjj = (iso) => { const d = teile(iso); return d.t + d.m + d.j }
export const jjjjmmtt = (iso) => String(iso).slice(0, 10).replace(/-/g, '')
export const betrag = (n) => Math.abs(Number(n)).toFixed(2).replace('.', ',')

/** Belegfeld 1: max. 36 Zeichen, nur Ziffern, Buchstaben und $ & % * + - / */
export function belegfeld(s) {
  return String(s || '')
    .replace(/[äÄ]/g, 'ae').replace(/[öÖ]/g, 'oe').replace(/[üÜ]/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^A-Za-z0-9$&%*+\-/]/g, '-').replace(/-+/g, '-').slice(0, 36)
}
const text = (s, max) => `"${String(s ?? '').replace(/[\r\n;]+/g, ' ').replace(/"/g, "'").slice(0, max)}"`
const leer = (s) => (s === null || s === undefined || s === '' ? '' : s)

/** Windows-1252 kodieren (DATEV erwartet ANSI) */
const CP1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f }
export function ansi(roh) {
  const str = roh.normalize('NFC')   // „ü“ vom Mac kann aus zwei Zeichen bestehen, das gäbe „u?“
  const out = new Uint8Array(str.length)
  let i = 0
  for (const ch of str) {
    const c = ch.codePointAt(0)
    out[i++] = c < 0x80 || (c >= 0xa0 && c <= 0xff) ? c : CP1252[ch] ?? 0x3f
  }
  return out.slice(0, i)
}

/* ---------- Kopfsatz ---------- */
export function wirtschaftsjahr(von, bis, firma) {
  const m = Number(firma.datev_wj_beginn_monat || 1)
  const beginn = (iso) => {
    const { j, m: mo } = teile(iso)
    const jahr = Number(mo) >= m ? Number(j) : Number(j) - 1
    return `${jahr}${z2(m)}01`
  }
  if (beginn(von) !== beginn(bis)) throw new Error('Der Zeitraum muss innerhalb eines Wirtschaftsjahres liegen (DATEV-Vorgabe). Bitte je Wirtschaftsjahr getrennt exportieren.')
  return beginn(von)
}

function zeitstempel(d = new Date()) {
  return `${d.getFullYear()}${z2(d.getMonth() + 1)}${z2(d.getDate())}${z2(d.getHours())}${z2(d.getMinutes())}${z2(d.getSeconds())}${String(d.getMilliseconds()).padStart(3, '0')}`
}

function pruefeStamm(firma) {
  const b = Number(firma.datev_beraternummer)
  const m = Number(firma.datev_mandantennummer)
  if (!b || b < 1001 || b > 9999999) throw new Error('Beraternummer fehlt oder ist ungültig (1001–9999999). Bitte vom Steuerberater erfragen und unter „Steuerberater“ eintragen.')
  if (!m || m < 1 || m > 99999) throw new Error('Mandantennummer fehlt oder ist ungültig (1–99999). Bitte vom Steuerberater erfragen.')
}

function kopf({ kategorie, name, version, firma, wjBeginn, von, bis, bezeichnung, erzeugt }) {
  const f = [
    '"EXTF"', 700, kategorie, `"${name}"`, version, erzeugt, '', '"RE"', '"Werkstatt-App"', '""',
    firma.datev_beraternummer, firma.datev_mandantennummer, wjBeginn, Number(firma.datev_sachkontenlaenge || 4),
    von ? jjjjmmtt(von) : '', bis ? jjjjmmtt(bis) : '', bezeichnung ? text(bezeichnung, 30) : '""', '"WA"',
    kategorie === 21 ? 1 : '', kategorie === 21 ? 0 : '', kategorie === 21 ? 0 : '', kategorie === 21 ? '"EUR"' : '""',
    '', '""', '', '', `"${firma.datev_kontenrahmen || '03'}"`, '', '', '""', '""',
  ]
  return f.join(';')
}

/* ---------- Buchungsstapel ---------- */
export const SPALTEN_BUCHUNG = [
  'Umsatz (ohne Soll/Haben-Kz)', 'Soll/Haben-Kennzeichen', 'WKZ Umsatz', 'Kurs', 'Basis-Umsatz', 'WKZ Basis-Umsatz', 'Konto',
  'Gegenkonto (ohne BU-Schlüssel)', 'BU-Schlüssel', 'Belegdatum', 'Belegfeld 1', 'Belegfeld 2', 'Skonto', 'Buchungstext',
  'Postensperre', 'Diverse Adressnummer', 'Geschäftspartnerbank', 'Sachverhalt', 'Zinssperre', 'Beleglink',
  ...Array.from({ length: 8 }, (_, i) => [`Beleginfo - Art ${i + 1}`, `Beleginfo - Inhalt ${i + 1}`]).flat(),
  'KOST1 - Kostenstelle', 'KOST2 - Kostenstelle', 'Kost-Menge', 'EU-Land u. UStID (Bestimmung)', 'EU-Steuersatz (Bestimmung)',
  'Abw. Versteuerungsart', 'Sachverhalt L+L', 'Funktionsergänzung L+L', 'BU 49 Hauptfunktionstyp', 'BU 49 Hauptfunktionsnummer',
  'BU 49 Funktionsergänzung',
  ...Array.from({ length: 20 }, (_, i) => [`Zusatzinformation - Art ${i + 1}`, `Zusatzinformation - Inhalt ${i + 1}`]).flat(),
  'Stück', 'Gewicht', 'Zahlweise', 'Forderungsart', 'Veranlagungsjahr', 'Zugeordnete Fälligkeit', 'Skontotyp', 'Auftragsnummer',
  'Buchungstyp', 'USt-Schlüssel (Anzahlungen)', 'EU-Mitgliedstaat (Anzahlungen)', 'Sachverhalt L+L (Anzahlungen)',
  'EU-Steuersatz (Anzahlungen)', 'Erlöskonto (Anzahlungen)', 'Herkunft-Kz', 'Leerfeld', 'KOST-Datum', 'SEPA-Mandatsreferenz',
  'Skontosperre', 'Gesellschaftername', 'Beteiligtennummer', 'Identifikationsnummer', 'Zeichnernummer', 'Postensperre bis',
  'Bezeichnung SoBil-Sachverhalt', 'Kennzeichen SoBil-Buchung', 'Festschreibung', 'Leistungsdatum', 'Datum Zuord. Steuerperiode',
  'Fälligkeit', 'Generalumkehr (GU)', 'Steuersatz', 'Land', 'Abrechnungsreferenz', 'BVV-Position',
  'EU-Land u. UStID (Ursprung)', 'EU-Steuersatz (Ursprung)', 'Abw. Skontokonto',
]

function buchungszeile(b) {
  const f = new Array(SPALTEN_BUCHUNG.length).fill('')
  f[0] = betrag(b.umsatz)
  f[1] = `"${b.sh}"`
  f[2] = '"EUR"'
  f[6] = b.konto
  f[7] = b.gegenkonto
  f[8] = '""'
  f[9] = ttmm(b.belegdatum)
  f[10] = `"${belegfeld(b.belegfeld1)}"`
  f[11] = '""'
  f[13] = text(b.text, 60)
  f[113] = 0 // Festschreibung: ausdrücklich 0 – festschreiben macht der Steuerberater
  if (b.leistungsdatum) f[114] = ttmmjjjj(b.leistungsdatum)
  return f.map(leer).join(';')
}

const sicher = (x) => round2(Number(x))

/**
 * Lieferantenrechnung je Steuersatz aufteilen. Maßgeblich ist der Bruttobetrag auf dem Beleg. Weichen die Positionen nur um
 * Rundungscents ab, trägt sie der größte Betrag. Weichen sie mehr ab (Fracht, Rabatt), wird nicht geraten, sondern gewarnt.
 */
export function eingangsGruppen(w, positionen) {
  const name = `${w.lieferant || ''} ${w.rechnung_lieferant_nr}`.trim(), beleg = w.beleg_brutto == null ? null : Number(w.beleg_brutto)
  const m = new Map()
  for (const p of positionen) { const s = Number(p.satz ?? 19); m.set(s, sicher((m.get(s) || 0) + sicher(Number(p.menge) * Number(p.ek_netto)))) }
  if (!m.size) return { gruppen: [], warnung: `${name}: keine Positionen, nicht exportiert. Bitte manuell buchen.` }
  const gruppen = [...m].map(([satz, netto]) => ({ satz, brutto: sicher(netto * (100 + satz) / 100) }))
  if (beleg == null) return { gruppen, warnung: null }
  if (gruppen.length === 1) return { gruppen: [{ satz: gruppen[0].satz, brutto: beleg }], warnung: null }
  const rest = sicher(beleg - gruppen.reduce((s, g) => s + g.brutto, 0))
  if (Math.abs(rest) > 0.05) return { gruppen: [], warnung: `${name}: Die Positionen ergeben ${betrag(beleg - rest)} €, auf dem Beleg stehen ${betrag(beleg)} €. Bei mehreren Steuersätzen bitte manuell buchen, nicht exportiert.` }
  const groesste = gruppen.reduce((a, g) => (Math.abs(g.brutto) > Math.abs(a.brutto) ? g : a))
  groesste.brutto = sicher(groesste.brutto + rest)
  return { gruppen, warnung: null }
}

/**
 * Erzeugt alle Buchungen eines Zeitraums.
 * rechnungen: festgeschriebene Rechnungen inkl. ust_aufschluesselung, kunde_snapshot
 * zahlungen:  [{betrag, datum, art, rechnung:{rechnungsnr, kunde_snapshot}}]
 * eingang:    [{rechnung_lieferant_nr, datum, lieferant, gruppen:[{satz, brutto}]}]
 */
export function buchungen({ firma, rechnungen = [], zahlungen = [], eingang = [] }) {
  const k = konten(firma)
  const out = []
  const warnungen = []
  for (const r of rechnungen) {
    const deb = debitor(r.kunde_snapshot, firma)
    const gruppen = r.ust_aufschluesselung || []
    const summe = sicher(gruppen.reduce((s, g) => s + Number(g.netto) + Number(g.ust), 0))
    if (r.summe_brutto != null && summe !== sicher(r.summe_brutto)) { warnungen.push(`${r.rechnungsnr}: Steueraufteilung (${betrag(summe)} €) passt nicht zur Rechnungssumme (${betrag(r.summe_brutto)} €), nicht exportiert. Bitte manuell buchen.`); continue }
    for (const g of gruppen) {
      const brutto = sicher(Number(g.netto) + Number(g.ust))
      if (!brutto) continue
      const satz = Number(g.ust_satz)
      if (g.art === 'diff') { warnungen.push(`${r.rechnungsnr}: ${betrag(brutto)} € differenzbesteuert (§ 25a UStG) – nicht exportiert, bitte manuell buchen.`); continue }
      const gegen = r.kleinunternehmer ? k.erloes0 : g.art ? k[ERLOES_ART[g.art]] : k[`erloes${satz}`] || null
      if (!gegen) { warnungen.push(`${r.rechnungsnr}: Steuersatz ${satz} % hat kein Erlöskonto – bitte manuell buchen.`); continue }
      const buche = (wert, konto, zusatz = '') => out.push({
        art: 'rechnung', umsatz: Math.abs(wert), sh: wert >= 0 ? 'S' : 'H', konto: deb, gegenkonto: konto,
        belegdatum: r.rechnungsdatum, belegfeld1: r.rechnungsnr, leistungsdatum: r.leistungsdatum,
        text: `${r.typ === 'storno' ? 'Storno ' : ''}${zusatz}${r.kunde_snapshot?.anzeigename || ''} ${r.rechnungsnr}`.trim(),
        rechnungsnr: r.rechnungsnr, brutto: wert,
      })
      const altteil = Number(g.altteil || 0)
      if (!altteil) { buche(brutto, gegen); continue }
      // Altteil: das Automatikkonto rechnet die Steuer aus dem Brutto. Deshalb Bemessungsgrundlage
      // inkl. Altteilwert buchen und den Altteilwert (nicht berechnet) gegen das Tauschkonto ausgleichen.
      if (!k.altteil) { warnungen.push(`${r.rechnungsnr}: Altteilsteuer auf ${betrag(altteil)} € – Rechnungsteil über ${betrag(brutto)} € nicht exportiert. Bitte das Konto „Verrechnung Altteilwert“ vom Steuerberater eintragen oder manuell buchen.`); continue }
      buche(sicher(brutto + altteil), gegen)
      buche(-altteil, k.altteil, 'Altteil ')
    }
  }
  for (const z of zahlungen) {
    const geld = { ueberweisung: k.bank, karte: k.karte, bar: k.kasse }[z.art]
    if (!geld) { warnungen.push(`Zahlung ${z.rechnung.rechnungsnr} vom ${z.datum} (Verrechnung) nicht exportiert – bitte manuell buchen.`); continue }
    out.push({
      art: 'zahlung', umsatz: Math.abs(z.betrag), sh: Number(z.betrag) >= 0 ? 'S' : 'H', konto: geld,
      gegenkonto: debitor(z.rechnung.kunde_snapshot, firma), belegdatum: z.datum, belegfeld1: z.rechnung.rechnungsnr,
      text: `Zahlung ${z.rechnung.kunde_snapshot?.anzeigename || ''} ${z.rechnung.rechnungsnr}`.trim(), brutto: Number(z.betrag),
    })
  }
  const kred = kreditorSammel(firma)
  for (const e of eingang) {
    if (e.warnung) warnungen.push(e.warnung)
    for (const g of e.gruppen) {
      // Kleinunternehmer dürfen keine Vorsteuer abziehen: ohne das Automatikkonto, das sie herausrechnen würde
      const gegen = firma.kleinunternehmer ? k.wareneinkauf0 : g.satz === 19 ? k.wareneinkauf19 : g.satz === 7 ? k.wareneinkauf7 : g.satz === 0 ? k.wareneinkauf0 : null
      if (!gegen || !g.brutto) { if (g.brutto) warnungen.push(`${e.lieferant} ${e.rechnung_lieferant_nr}: Steuersatz ${g.satz} % – bitte manuell buchen.`); continue }
      out.push({
        art: 'eingang', umsatz: Math.abs(g.brutto), sh: g.brutto >= 0 ? 'H' : 'S', konto: kred, gegenkonto: gegen,
        belegdatum: e.datum, belegfeld1: e.rechnung_lieferant_nr, text: `${e.lieferant || ''} ${e.rechnung_lieferant_nr}`.trim(), brutto: g.brutto,
      })
    }
  }
  return { buchungen: out, warnungen }
}

export function buchungsstapelCsv({ firma, von, bis, buchungen: liste, bezeichnung }) {
  pruefeStamm(firma)
  const wj = wirtschaftsjahr(von, bis, firma)
  for (const b of liste) {
    if (b.belegdatum < von || b.belegdatum > bis) throw new Error(`Buchung ${b.belegfeld1} (${b.belegdatum}) liegt außerhalb des Zeitraums.`)
  }
  const zeilen = [
    kopf({ kategorie: 21, name: 'Buchungsstapel', version: 13, firma, wjBeginn: wj, von, bis, bezeichnung, erzeugt: zeitstempel() }),
    SPALTEN_BUCHUNG.join(';'),
    ...liste.map(buchungszeile),
  ]
  return zeilen.join('\r\n') + '\r\n'
}

/* ---------- Debitoren-Stammdaten ---------- */
export const SPALTEN_DEBITOREN = [
  'Konto', 'Name (Adressattyp Unternehmen)', 'Unternehmensgegenstand', 'Name (Adressattyp natürl. Person)',
  'Vorname (Adressattyp natürl. Person)', 'Name (Adressattyp keine Angabe)', 'Adressattyp', 'Kurzbezeichnung', 'EU-Land',
  'EU-UStID', 'Anrede', 'Titel/Akad. Grad', 'Adelstitel', 'Namensvorsatz', 'Adressart', 'Straße', 'Postfach', 'Postleitzahl',
  'Ort', 'Land', 'Versandzusatz', 'Adresszusatz', 'Abweichende Anrede', 'Abw. Zustellbezeichnung 1', 'Abw. Zustellbezeichnung 2',
  'Kennz. Korrespondenzadresse', 'Adresse Gültig von', 'Adresse Gültig bis', 'Telefon', 'Bemerkung (Telefon)',
  'Telefon GL', 'Bemerkung (Telefon GL)', 'E-Mail', 'Bemerkung (E-Mail)', 'Internet', 'Bemerkung (Internet)', 'Fax',
  'Bemerkung (Fax)', 'Sonstige', 'Bemerkung (Sonstige)',
]

export function debitorenCsv({ firma, kunden, von, bis }) {
  pruefeStamm(firma)
  const wj = wirtschaftsjahr(von, bis, firma)
  const zeilen = [
    kopf({ kategorie: 16, name: 'Debitoren/Kreditoren', version: 5, firma, wjBeginn: wj, erzeugt: zeitstempel() }),
    SPALTEN_DEBITOREN.join(';'),
  ]
  const gesehen = new Set()
  for (const K of kunden) {
    const konto = debitor(K, firma)
    if (gesehen.has(konto)) continue
    gesehen.add(konto)
    const f = new Array(SPALTEN_DEBITOREN.length).fill('')
    const firmaName = K.firmenname
    f[0] = konto
    if (firmaName) { f[1] = text(firmaName, 50); f[6] = 2 } else { f[3] = text(K.nachname, 30); f[4] = text(K.vorname, 30); f[6] = 1 }
    f[7] = text(K.anzeigename, 15)
    const ust = (K.ust_id || '').replace(/\s/g, '')
    if (/^[A-Z]{2}/.test(ust)) { f[8] = `"${ust.slice(0, 2)}"`; f[9] = `"${ust.slice(2)}"` }
    if (!firmaName && K.anrede) f[10] = text(K.anrede, 30)
    f[14] = '"STR"'
    f[15] = text(K.strasse, 36)
    f[17] = text(K.plz, 10)
    f[18] = text(K.ort, 30)
    f[19] = `"${(K.land || 'DE').slice(0, 2)}"`
    f[28] = text(K.telefon || K.mobil, 60)
    f[32] = text(K.email, 60)
    zeilen.push(f.map(leer).join(';'))
  }
  return zeilen.join('\r\n') + '\r\n'
}

/** Strukturprüfung einer erzeugten Datei (für Tests und vor dem Download) */
export function pruefeDatei(csv) {
  const zeilen = csv.replace(/\r\n$/, '').split('\r\n')
  const k = zeilen[0].split(';')
  if (k.length !== 31) throw new Error(`Kopfsatz hat ${k.length} statt 31 Felder`)
  const spalten = zeilen[1].split(';').length
  zeilen.slice(2).forEach((z, i) => {
    const n = z.split(';').length
    if (n !== spalten) throw new Error(`Zeile ${i + 3} hat ${n} statt ${spalten} Felder`)
  })
  return { kopf: k.length, spalten, datensaetze: zeilen.length - 2 }
}
