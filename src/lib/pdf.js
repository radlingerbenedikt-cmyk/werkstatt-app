import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { girocodeFuerRechnung, qrMatrix } from './girocode.js'
import { steuerZeilen, UST_ARTEN, ustHinweise } from './steuer.js'

const MM = 72 / 25.4
const W = 210 * MM
const H = 297 * MM
const L = 20 * MM
const R = W - 15 * MM
const UNTEN = 32 * MM

const grau = rgb(0.42, 0.45, 0.5)
const schwarz = rgb(0.1, 0.12, 0.15)
const linie = rgb(0.8, 0.82, 0.85)
const akzent = rgb(0.91, 0.35, 0.05)

const eurF = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const eur = (n) => eurF.format(n) + ' €'
const zahl = (n) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(n)
const dat = (d) => (d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('de-DE') : '')

/** Standardschrift kann nur WinAnsi – alles andere ersetzen */
const ERLAUBT = /[ -~ -ÿ€–—„“”‚‘’•…]/
const san = (s) => [...String(s ?? '')].map((c) => (c === '\n' ? c : ERLAUBT.test(c) ? c : c === '→' ? '->' : '?')).join('')

function umbrechen(text, font, size, breite) {
  const zeilen = []
  for (const absatz of san(text).split('\n')) {
    let akt = ''
    for (const wort of absatz.split(' ')) {
      const test = akt ? akt + ' ' + wort : wort
      if (font.widthOfTextAtSize(test, size) <= breite) akt = test
      else {
        if (akt) zeilen.push(akt)
        akt = wort
        while (font.widthOfTextAtSize(akt, size) > breite && akt.length > 1) {
          let i = akt.length
          while (i > 1 && font.widthOfTextAtSize(akt.slice(0, i), size) > breite) i--
          zeilen.push(akt.slice(0, i))
          akt = akt.slice(i)
        }
      }
    }
    zeilen.push(akt)
  }
  return zeilen
}

export async function rechnungPdf(d) {
  const doc = await PDFDocument.create()
  const fn = await doc.embedFont(StandardFonts.Helvetica)
  const fb = await doc.embedFont(StandardFonts.HelveticaBold)
  const F = d.F
  const K = d.K

  const angebot = d.typ === 'angebot'
  const titel = angebot ? 'Kostenvoranschlag' : d.typ === 'storno' ? 'Stornorechnung' : 'Rechnung'
  doc.setTitle(san(`${titel} ${d.nr || 'Entwurf'}`))
  doc.setAuthor(san(F.name || ''))
  doc.setProducer('Werkstatt-App')
  doc.setCreator('Werkstatt-App')
  // Feste Zeitstempel → gleiche Rechnung ergibt immer dieselbe Datei
  const zeit = d.festgeschrieben_am ? new Date(d.festgeschrieben_am) : new Date()
  doc.setCreationDate(zeit)
  doc.setModificationDate(zeit)

  let page
  let y
  const seiten = []

  const text = (t, x, yy, { font = fn, size = 9.5, color = schwarz, align = 'left' } = {}) => {
    const s = san(t)
    const w = font.widthOfTextAtSize(s, size)
    const xx = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x
    page.drawText(s, { x: xx, y: yy, size, font, color })
  }

  const fusszeile = () => {
    const y0 = 18 * MM
    page.drawLine({ start: { x: L, y: y0 + 14 }, end: { x: R, y: y0 + 14 }, thickness: 0.5, color: linie })
    const spalten = [
      [F.name, F.strasse, [F.plz, F.ort].filter(Boolean).join(' ')],
      [F.telefon && `Tel. ${F.telefon}`, F.email, F.web],
      [F.geschaeftsfuehrer && `GF: ${F.geschaeftsfuehrer}`, F.handelsregister, F.steuernummer && `St.-Nr. ${F.steuernummer}`, F.ust_id && `USt-IdNr. ${F.ust_id}`],
      [F.bank, F.iban && `IBAN ${F.iban}`, F.bic && `BIC ${F.bic}`],
    ]
    const sb = (R - L) / 4
    spalten.forEach((sp, i) => sp.filter(Boolean).forEach((z, j) => text(z, L + i * sb, y0 + 4 - j * 8.5, { size: 6.8, color: grau })))
  }

  const tabellenKopf = () => {
    page.drawRectangle({ x: L, y: y - 4, width: R - L, height: 16, color: rgb(0.95, 0.96, 0.97) })
    const o = { font: fb, size: 8.5, color: grau }
    text('Pos.', L + 3, y + 1, o)
    text('Bezeichnung', L + 30, y + 1, o)
    text('Menge', COL.menge, y + 1, { ...o, align: 'right' })
    text('Einzelpreis', COL.preis, y + 1, { ...o, align: 'right' })
    text('Rabatt', COL.rabatt, y + 1, { ...o, align: 'right' })
    text('USt', COL.ust, y + 1, { ...o, align: 'right' })
    text('Gesamt', R - 3, y + 1, { ...o, align: 'right' })
    y -= 20
  }

  const COL = { menge: L + 300, preis: L + 370, rabatt: L + 410, ust: L + 440 }
  const BEZ_BREITE = COL.menge - 50 - (L + 30)

  const neueSeite = (erste) => {
    page = doc.addPage([W, H])
    seiten.push(page)
    fusszeile()
    if (!d.fest && !angebot) {
      page.drawText('ENTWURF', { x: 150, y: 380, size: 90, font: fb, color: rgb(0.93, 0.93, 0.93), rotate: { type: 'degrees', angle: 35 } })
    }
    if (!erste) {
      y = H - 20 * MM
      text(`${titel} ${d.nr || ''} – Fortsetzung`, L, y, { font: fb, size: 10 })
      y -= 24
      tabellenKopf()
    }
  }

  // ---------- Seite 1: Kopf ----------
  neueSeite(true)
  y = H - 20 * MM
  text(F.name, R, y, { font: fb, size: 15, align: 'right' })
  page.drawRectangle({ x: R - 40, y: y - 8, width: 40, height: 2, color: akzent })
  let yy = y - 20
  for (const z of [F.strasse, [F.plz, F.ort].filter(Boolean).join(' '), F.telefon && `Tel. ${F.telefon}`, F.email].filter(Boolean)) {
    text(z, R, yy, { size: 8.5, color: grau, align: 'right' }); yy -= 11
  }

  // Anschriftfeld (DIN 5008 Form B)
  const ay = H - 50 * MM
  text([F.name, F.strasse, [F.plz, F.ort].filter(Boolean).join(' ')].filter(Boolean).join(' · '), L, ay, { size: 6.8, color: grau })
  page.drawLine({ start: { x: L, y: ay - 3 }, end: { x: L + 85 * MM, y: ay - 3 }, thickness: 0.4, color: linie })
  const empf = [
    K.firmenname,
    K.firmenname ? null : [K.anrede, K.vorname, K.nachname].filter(Boolean).join(' '),
    K.firmenname && (K.vorname || K.nachname) ? `z. Hd. ${[K.vorname, K.nachname].filter(Boolean).join(' ')}` : null,
    K.strasse,
    [K.plz, K.ort].filter(Boolean).join(' '),
    K.land && K.land !== 'DE' ? K.land : null,
  ].filter(Boolean)
  empf.forEach((z, i) => text(z, L, ay - 16 - i * 13, { size: 10.5 }))

  // Infoblock rechts
  const info = [
    [angebot ? 'Nummer' : `${titel}snummer`, d.nr || 'noch offen'],
    [angebot ? 'Datum' : `${titel}sdatum`, dat(d.datum) || dat(new Date().toISOString())],
    !angebot && [d.bis ? 'Leistungszeitraum' : 'Leistungsdatum', d.bis ? `${dat(d.leistungsdatum)} – ${dat(d.bis)}` : dat(d.leistungsdatum)],
    ['Kundennummer', K.kundennr],
    K.ust_id && ['USt-IdNr. Kunde', K.ust_id],
    d.FZ?.kennzeichen && ['Kennzeichen', d.FZ.kennzeichen],
    d.FZ && (d.FZ.marke || d.FZ.modell) && ['Fahrzeug', [d.FZ.marke, d.FZ.modell].filter(Boolean).join(' ')],
    d.FZ?.fin && ['FIN', d.FZ.fin],
    d.km && ['km-Stand', zahl(d.km)],
  ].filter(Boolean)
  let iy = ay - 4
  const ix = W - 85 * MM
  for (const [k, v] of info) {
    text(k, ix, iy, { size: 8.5, color: grau })
    text(v ?? '', R, iy, { size: 8.5, align: 'right' })
    iy -= 12
  }

  y = Math.min(ay - 16 - empf.length * 13, iy) - 30
  text(`${titel}${d.nr ? ' ' + d.nr : ''}`, L, y, { font: fb, size: 16 })
  y -= 22

  if (d.typ === 'storno' && d.original) {
    text(`Storno zu Rechnung ${d.original.rechnungsnr} vom ${dat(d.original.rechnungsdatum)}${d.storno_grund ? ` – Grund: ${d.storno_grund}` : ''}`, L, y, { size: 9.5 })
    y -= 18
  } else if (d.kopftext) {
    for (const z of umbrechen(d.kopftext, fn, 9.5, R - L)) { text(z, L, y); y -= 13 }
    y -= 6
  } else {
    text(angebot ? 'Für die gewünschten Arbeiten rechnen wir mit folgenden Kosten:' : 'Für die erbrachten Leistungen berechnen wir Ihnen:', L, y); y -= 18
  }

  // ---------- Positionen ----------
  tabellenKopf()
  for (const p of d.pos) {
    const zeilen = umbrechen(p.altteil ? `${p.bezeichnung}\n(Altteil in Zahlung genommen, Wert ${eur(p.altteil)})` : p.bezeichnung, fn, 9.5, BEZ_BREITE)
    const hoehe = zeilen.length * 12 + 6
    if (y - hoehe < UNTEN + 20) neueSeite(false)
    text(String(p.pos), L + 3, y)
    zeilen.forEach((z, i) => text(z, L + 30, y - i * 12))
    text(`${zahl(p.menge)} ${p.einheit || ''}`, COL.menge, y, { align: 'right' })
    text(eur(p.preis), COL.preis, y, { align: 'right' })
    text(p.rabatt ? `${zahl(p.rabatt)} %` : '', COL.rabatt, y, { align: 'right' })
    text(`${zahl(p.satz)} %`, COL.ust, y, { align: 'right' })
    text(eur(p.netto), R - 3, y, { align: 'right' })
    y -= hoehe
    page.drawLine({ start: { x: L, y: y + 8 }, end: { x: R, y: y + 8 }, thickness: 0.3, color: linie })
  }

  // ---------- Summen ----------
  const steuern = d.klein ? [] : steuerZeilen(d.gruppen)
  const summenZeilen = 2 + steuern.length
  if (y - summenZeilen * 14 - 90 < UNTEN) neueSeite(false)
  y -= 8
  const sx = R - 240
  const zeile = (k, v, bold) => {
    text(k, sx, y, { font: bold ? fb : fn, size: bold ? 11 : 9.5 })
    text(v, R - 3, y, { font: bold ? fb : fn, size: bold ? 11 : 9.5, align: 'right' })
    y -= bold ? 18 : 14
  }
  zeile('Summe netto', eur(d.netto))
  for (const g of steuern) zeile(g.art ? `${UST_ARTEN[g.art].label} ${eur(g.basis)}` : `zzgl. ${zahl(g.satz)} % USt auf ${g.altteil ? 'Altteilwert ' : ''}${eur(g.basis)}`, eur(g.ust))
  page.drawLine({ start: { x: sx, y: y + 10 }, end: { x: R, y: y + 10 }, thickness: 1, color: schwarz })
  y -= 2
  zeile(angebot ? 'Voraussichtlich gesamt' : d.typ === 'storno' ? 'Gutschriftsbetrag' : 'Rechnungsbetrag', eur(d.brutto), true)
  y -= 10

  // ---------- Hinweise ----------
  const hinweise = []
  if (d.klein) hinweise.push('Gemäß § 19 UStG wird keine Umsatzsteuer berechnet.')
  hinweise.push(...ustHinweise(d.gruppen))
  if (angebot) hinweise.push('Dieser Kostenvoranschlag ist unverbindlich. Zeigt sich bei der Arbeit, dass es wesentlich teurer wird, melden wir uns vorher bei Ihnen.')
  else if (d.typ === 'storno') hinweise.push('Der Betrag wird Ihnen gutgeschrieben bzw. mit offenen Forderungen verrechnet.')
  else if (d.brutto > 0) {
    hinweise.push(d.zahlungsziel
      ? `Bitte überweisen Sie den Rechnungsbetrag bis zum ${dat(d.zahlungsziel)}${F.iban ? ` auf das Konto IBAN ${F.iban}${F.bic ? `, BIC ${F.bic}` : ''}` : ''} unter Angabe der Rechnungsnummer.`
      : 'Zahlbar ohne Abzug.')
  }
  if (d.fusstext) hinweise.push(d.fusstext)
  for (const h of hinweise) {
    for (const z of umbrechen(h, fn, 9.5, R - L)) {
      if (y < UNTEN + 10) neueSeite(false)
      text(z, L, y); y -= 13
    }
    y -= 4
  }

  // ---------- GiroCode (QR zum Überweisen) ----------
  const giro = d.fest && F.iban ? girocodeFuerRechnung(d) : null
  if (giro) {
    const { n, an } = qrMatrix(giro)
    const groesse = 26 * MM
    const modul = groesse / (n + 2)
    if (y - groesse - 10 < UNTEN) neueSeite(false)
    const oben = y - 4
    const x0 = L
    page.drawRectangle({ x: x0, y: oben - groesse, width: groesse, height: groesse, color: rgb(1, 1, 1) })
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (an(c, r)) page.drawRectangle({ x: x0 + (c + 1) * modul, y: oben - (r + 2) * modul, width: modul, height: modul, color: schwarz })
    }
    text('Bequem bezahlen mit GiroCode', x0 + groesse + 10, oben - 12, { font: fb, size: 9.5 })
    const erkl = umbrechen('QR-Code mit der Banking-App scannen – Empfänger, IBAN, Betrag und Rechnungsnummer sind dann schon ausgefüllt.', fn, 8.5, 70 * MM)
    erkl.forEach((z, i) => text(z, x0 + groesse + 10, oben - 26 - i * 11, { size: 8.5, color: grau }))
    y = oben - groesse - 8
  }

  // Seitenzahlen
  seiten.forEach((pg, i) => {
    page = pg
    text(`Seite ${i + 1} von ${seiten.length}`, R, 10 * MM, { size: 7, color: grau, align: 'right' })
  })

  return doc.save()
}
