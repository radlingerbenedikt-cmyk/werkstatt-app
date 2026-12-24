import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import QRCode from 'qrcode'
import { passend, zeile as san } from './pdftext.js'

const MM = 72 / 25.4
const POS = [['VL', 'vorne links'], ['VR', 'vorne rechts'], ['HL', 'hinten links'], ['HR', 'hinten rechts']]

/** Reifenetiketten 100 × 60 mm, eins je Rad, mit QR-Code der Einlagerungsnummer */
export async function reifenEtiketten(e, { firma, kunde, fahrzeug }) {
  const doc = await PDFDocument.create()
  const fn = await doc.embedFont(StandardFonts.Helvetica)
  const fb = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle(san(`Etiketten ${e.einlagerungsnr}`))
  const qrPng = await doc.embedPng(await QRCode.toDataURL(e.einlagerungsnr, { margin: 0, width: 300, errorCorrectionLevel: 'M' }))
  const W = 100 * MM
  const H = 60 * MM
  for (const [kurz, lang] of POS) {
    const p = doc.addPage([W, H])
    const qr = 40 * MM
    p.drawImage(qrPng, { x: 4 * MM, y: H - 4 * MM - qr, width: qr, height: qr })
    const x = 48 * MM
    let y = H - 9 * MM
    const rein = (t, o) => { const r = passend(t, o.font, o.size, W - x - 4 * MM, o.size * (o.size > 12 ? 0.5 : 0.7)); p.drawText(r.t, { ...o, size: r.size }) }
    rein(e.lagerplatz || '', { x, y, size: 22, font: fb })
    y -= 9 * MM
    p.drawText(san(kurz), { x, y, size: 18, font: fb, color: rgb(0.91, 0.35, 0.05) })
    p.drawText(san(lang), { x: x + fb.widthOfTextAtSize(kurz, 18) + 6, y: y + 2, size: 8, font: fn })
    y -= 7 * MM
    rein(fahrzeug?.kennzeichen || '', { x, y, size: 12, font: fb })
    y -= 5 * MM
    rein(kunde?.anzeigename || '', { x, y, size: 8.5, font: fn })
    y -= 4.5 * MM
    rein([e.dimension, e.saison && (e.saison === 'winter' ? 'Winter' : e.saison === 'sommer' ? 'Sommer' : 'Ganzjahr')].filter(Boolean).join(' · '), { x, y, size: 8, font: fn })
    const nr = san(`${e.einlagerungsnr}${e.mit_felge ? ' · mit Felge' : ''}`)
    p.drawText(nr, { x: 4 * MM, y: 4.5 * MM, size: 7.5, font: fn, color: rgb(0.4, 0.4, 0.4) })
    const wer = passend(firma?.name || '', fn, 7, W - 11 * MM - fn.widthOfTextAtSize(nr, 7.5))
    p.drawText(wer.t, { x: W - 4 * MM - fn.widthOfTextAtSize(wer.t, wer.size), y: 4.5 * MM, size: wer.size, font: fn, color: rgb(0.4, 0.4, 0.4) })
  }
  return doc.save()
}
