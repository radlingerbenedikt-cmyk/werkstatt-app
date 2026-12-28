import { landZeile } from './land.js'
import { ibanText } from './eingabe.js'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { isoDatum } from './format.js'
import { round2 } from './steuer.js'
import { passend, san, umbrechen } from './pdftext.js'

export const STUFE = { 1: 'Zahlungserinnerung', 2: 'Mahnung', 3: 'Letzte Mahnung' }
// Kalendertage, nicht 24-Stunden-Blöcke: Über die Sommerzeit-Umstellung fehlte sonst ein Zinstag
const nr = (iso) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86400000
const tage = (von, heute) => Math.max(0, nr(heute) - nr(von))
const dat = (d) => (d ? new Date(d.length === 10 ? d + 'T00:00:00' : d).toLocaleDateString('de-DE') : '')
const eurF = (n) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(n)

/**
 * Gebühren und Zinsen für die nächste Stufe.
 * v = Zeile aus v_mahnwesen, frueher = bisherige Mahnungen dieser Rechnung
 * Verzug beginnt (vorsichtig gerechnet) mit der ersten Erinnerung.
 */
export function berechne(v, firma, stufe, frueher = [], heute = isoDatum()) {
  const b2b = v.kunde_typ === 'gewerbe'
  const pauschaleSchon = frueher.some((m) => Number(m.pauschale) > 0)
  const pauschale = b2b && firma?.mahn_pauschale_b2b && stufe >= 2 && !pauschaleSchon ? 40 : 0
  // Bei Geschäftskunden deckt die 40-€-Pauschale die Mahnkosten ab (§ 288 Abs. 5 BGB)
  const gebuehr = b2b && (pauschale || pauschaleSchon) ? 0 : stufe === 2 ? Number(firma?.mahn_gebuehr_2 || 0) : stufe === 3 ? Number(firma?.mahn_gebuehr_3 || 0) : 0
  const zinssatz = round2(Number(firma?.basiszinssatz ?? 0) + (b2b ? 9 : 5))
  const verzugTage = stufe >= 2 && v.verzug_seit ? tage(v.verzug_seit, heute) : 0
  const zinsen = round2((Number(v.offen) * zinssatz * verzugTage) / 100 / 365)
  const bisher = frueher.reduce((s, m) => s + Number(m.gebuehr) + Number(m.pauschale), 0)
  return {
    stufe, b2b, gebuehr, pauschale, zinssatz, zinsen, verzugTage, bisher: round2(bisher),
    frist_bis: new Date((nr(heute) + Number(firma?.mahn_frist_tage || 10)) * 86400000).toISOString().slice(0, 10),
    gesamt: round2(Number(v.offen) + bisher + gebuehr + pauschale + zinsen),
  }
}

export function mahnText(stufe, v, c, firma) {
  const kosten = [
    c.bisher > 0 && `bisherige Mahnkosten ${eurF(c.bisher)}`,
    c.gebuehr > 0 && `Mahngebühr ${eurF(c.gebuehr)}`,
    c.pauschale > 0 && `Verzugspauschale nach § 288 Abs. 5 BGB ${eurF(c.pauschale)}`,
    c.zinsen > 0 && `Verzugszinsen ${eurF(c.zinsen)} (${String(c.zinssatz).replace('.', ',')} % p. a. für ${c.verzugTage} Tage)`,
  ].filter(Boolean)
  const bank = firma?.iban ? `\n\nBitte überweisen Sie auf: ${ibanText(firma.iban)}${firma.bank ? ` (${firma.bank})` : ''}, Verwendungszweck: ${v.rechnungsnr}` : ''
  if (stufe === 1) {
    return `sicher ist es Ihrer Aufmerksamkeit entgangen: Unsere Rechnung ${v.rechnungsnr} vom ${dat(v.rechnungsdatum)} war am ${dat(v.zahlungsziel)} fällig. Der offene Betrag von ${eurF(v.offen)} ist bei uns noch nicht eingegangen.\n\nBitte überweisen Sie den Betrag bis zum ${dat(c.frist_bis)}.${bank}\n\nSollte sich Ihre Zahlung mit diesem Schreiben überschnitten haben, betrachten Sie es bitte als gegenstandslos.`
  }
  if (stufe === 2) {
    return `leider haben wir auf unsere Zahlungserinnerung noch keinen Zahlungseingang für die Rechnung ${v.rechnungsnr} vom ${dat(v.rechnungsdatum)} feststellen können. Sie befinden sich mit der Zahlung in Verzug.\n\nOffener Rechnungsbetrag: ${eurF(v.offen)}${kosten.length ? '\nzuzüglich ' + kosten.join(', ') : ''}\nGesamt: ${eurF(c.gesamt)}\n\nBitte überweisen Sie den Gesamtbetrag bis spätestens ${dat(c.frist_bis)}.${bank}`
  }
  return `trotz Zahlungserinnerung und Mahnung ist die Rechnung ${v.rechnungsnr} vom ${dat(v.rechnungsdatum)} weiterhin offen.\n\nOffener Rechnungsbetrag: ${eurF(v.offen)}${kosten.length ? '\nzuzüglich ' + kosten.join(', ') : ''}\nGesamt: ${eurF(c.gesamt)}\n\nWir fordern Sie letztmalig auf, den Gesamtbetrag bis zum ${dat(c.frist_bis)} zu überweisen. Geht die Zahlung bis dahin nicht ein, werden wir ohne weitere Ankündigung ein gerichtliches Mahnverfahren einleiten bzw. die Forderung an ein Inkassounternehmen übergeben. Die dadurch entstehenden Kosten gehen zu Ihren Lasten.${bank}`
}

/* ---------- PDF (Brief mit Anschriftenfeld DIN 5008) ---------- */
const MM = 72 / 25.4
const W = 210 * MM
const H = 297 * MM
const L = 25 * MM
const R = W - 20 * MM
const grau = rgb(0.42, 0.45, 0.5)
const schwarz = rgb(0.1, 0.12, 0.15)
const linie = rgb(0.8, 0.82, 0.85)

/** m = gespeicherte Mahnung, v = v_mahnwesen-Zeile, K = Kunde (Snapshot), F = Firma */
export async function mahnungPdf({ m, v, K, F, text, anrede }) {
  const doc = await PDFDocument.create()
  const fn = await doc.embedFont(StandardFonts.Helvetica)
  const fb = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle(san(`${STUFE[m.stufe]} ${v.rechnungsnr}`))
  doc.setAuthor(san(F?.name || ''))
  doc.setProducer('Werkstatt-App')
  let page
  const fuss = [F?.name, F?.iban && `IBAN ${ibanText(F.iban)}`, F?.bic && `BIC ${F.bic}`, F?.bank, F?.steuernummer && `St.-Nr. ${F.steuernummer}`, F?.handelsregister, F?.geschaeftsfuehrer && `GF ${F.geschaeftsfuehrer}`].filter(Boolean).join(' · ')
  const neueSeite = () => {
    page = doc.addPage([W, H])
    page.drawLine({ start: { x: L, y: 18 * MM }, end: { x: R, y: 18 * MM }, thickness: 0.5, color: linie })
    umbrechen(fuss, fn, 7, R - L).forEach((z, i) => page.drawText(z, { x: L, y: 14 * MM - i * 9, size: 7, font: fn, color: grau }))
  }
  neueSeite()
  const kopf = [F?.strasse, [F?.plz, F?.ort].filter(Boolean).join(' '), F?.telefon && `Tel. ${F.telefon}`, F?.email].filter(Boolean)
  const kb = Math.max(0, ...kopf.map((t) => fn.widthOfTextAtSize(san(t), 8.5)))
  const wer = passend(F?.name || '', fb, 13, R - L - kb - 12, 7)
  page.drawText(wer.t, { x: L, y: H - 20 * MM, size: wer.size, font: fb, color: schwarz })
  kopf.forEach((t, i) => page.drawText(san(t), { x: R - fn.widthOfTextAtSize(san(t), 8.5), y: H - 18 * MM - i * 11, size: 8.5, font: fn, color: grau }))

  // Anschriftenfeld
  let y = H - 50 * MM
  const ab = passend([F?.name, F?.strasse, [F?.plz, F?.ort].filter(Boolean).join(' ')].filter(Boolean).join(' · '), fn, 7, R - 62 * MM - L)
  page.drawText(ab.t, { x: L, y: y + 4, size: ab.size, font: fn, color: grau })
  y -= 12
  const adr = [K.firmenname || [K.anrede, K.vorname, K.nachname].filter(Boolean).join(' ') || K.anzeigename, K.firmenname && [K.vorname, K.nachname].filter(Boolean).join(' '), K.strasse, [K.plz, K.ort].filter(Boolean).join(' '), landZeile(K.land)].filter(Boolean)
  adr.flatMap((t) => umbrechen(t, fn, 10.5, R - 62 * MM - L)).forEach((t) => { page.drawText(san(t), { x: L, y, size: 10.5, font: fn, color: schwarz }); y -= 13 })

  // Infoblock rechts
  const info = [['Datum', dat(m.datum)], ['Kundennr.', K.kundennr || ''], ['Rechnung', v.rechnungsnr]]
  info.forEach(([k, w], i) => {
    page.drawText(san(k), { x: R - 60 * MM, y: H - 62 * MM - i * 13, size: 9, font: fn, color: grau })
    page.drawText(san(w), { x: R - 30 * MM, y: H - 62 * MM - i * 13, size: 9, font: fb, color: schwarz })
  })

  y = H - 105 * MM
  page.drawText(san(`${STUFE[m.stufe]} zur Rechnung ${v.rechnungsnr}`), { x: L, y, size: 14, font: fb, color: schwarz })
  y -= 24
  const zeilen = umbrechen(`${anrede}\n\n${text}`, fn, 10, R - L)
  const platz = (h) => { if (y - h < 24 * MM) { neueSeite(); y = H - 25 * MM } }
  for (const z of zeilen) { platz(0); page.drawText(z, { x: L, y, size: 10, font: fn, color: schwarz }); y -= 14 }

  // Aufstellung bleibt zusammen
  y -= 10
  platz(110)
  const posten = [
    [`Rechnung ${v.rechnungsnr} vom ${dat(v.rechnungsdatum)}`, Number(v.summe_brutto)],
    Number(v.bezahlt) > 0 && ['bereits bezahlt', -Number(v.bezahlt)],
    m.bisher > 0 && ['Mahnkosten aus früheren Schreiben', m.bisher],
    Number(m.gebuehr) > 0 && ['Mahngebühr', Number(m.gebuehr)],
    Number(m.pauschale) > 0 && ['Verzugspauschale § 288 Abs. 5 BGB', Number(m.pauschale)],
    Number(m.zinsen) > 0 && [`Verzugszinsen ${String(m.zinssatz).replace('.', ',')} % p. a.`, Number(m.zinsen)],
  ].filter(Boolean)
  page.drawLine({ start: { x: L, y: y + 10 }, end: { x: R, y: y + 10 }, thickness: 0.6, color: linie })
  for (const [t, b] of posten) {
    page.drawText(san(t), { x: L, y, size: 9.5, font: fn, color: schwarz })
    const s = eurF(b)
    page.drawText(san(s), { x: R - fn.widthOfTextAtSize(san(s), 9.5), y, size: 9.5, font: fn, color: schwarz })
    y -= 14
  }
  const gesamt = posten.reduce((s, [, b]) => s + b, 0)
  page.drawLine({ start: { x: L, y: y + 10 }, end: { x: R, y: y + 10 }, thickness: 0.6, color: linie })
  page.drawText('Zu zahlen', { x: L, y: y - 2, size: 10.5, font: fb, color: schwarz })
  const gs = eurF(round2(gesamt))
  page.drawText(san(gs), { x: R - fb.widthOfTextAtSize(san(gs), 10.5), y: y - 2, size: 10.5, font: fb, color: schwarz })
  page.drawText(san(`zahlbar bis ${dat(m.frist_bis)}`), { x: L, y: y - 16, size: 9, font: fn, color: grau })

  // Der Gruß steht unten auf dem Blatt. Reicht der Platz nicht, beginnt eine zweite Seite statt übereinander zu drucken
  if (y - 34 < 40 * MM) { neueSeite(); y = H - 40 * MM } else y = 40 * MM
  page.drawText('Mit freundlichen Grüßen', { x: L, y, size: 10, font: fn, color: schwarz })
  page.drawText(san(F?.geschaeftsfuehrer || F?.inhaber || F?.name || ''), { x: L, y: y - 26, size: 10, font: fn, color: schwarz })

  return doc.save()
}

export const anredeBrief = (K) => {
  if (!K.firmenname && K.nachname && /^herr$/i.test(K.anrede || '')) return `Sehr geehrter Herr ${K.nachname},`
  if (!K.firmenname && K.nachname && /^frau$/i.test(K.anrede || '')) return `Sehr geehrte Frau ${K.nachname},`
  const n = [K.vorname, K.nachname].filter(Boolean).join(' ')
  return n ? `Guten Tag ${n},` : 'Sehr geehrte Damen und Herren,'
}

/** Seit wann gilt der aktuelle Basiszinssatz? Er wird zum 1. Januar und 1. Juli neu festgelegt (§ 247 BGB) */
export const basiszinsStand = (heute = new Date()) => `1.${heute.getMonth() < 6 ? 1 : 7}.${heute.getFullYear()}`
