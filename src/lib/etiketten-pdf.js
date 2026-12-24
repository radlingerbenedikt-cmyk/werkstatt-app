import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import QRCode from 'qrcode'
import { passend, zeile as san } from './pdftext.js'

const MM = 72 / 25.4

/** Eine Seite je Etikett, genau so groß wie die Rolle. Nur Schwarz: Thermodrucker können kein Grau. */
export async function etikettenPdf(etiketten, format, titel = 'Etiketten') {
  const doc = await PDFDocument.create(), fn = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle(san(titel))
  const W = format.b * MM, H = format.h * MM, rand = Math.min(2.5, format.h * .08) * MM, bilder = new Map()
  for (const { zeilen, qr, anzahl = 1 } of etiketten) {
    if (qr && !bilder.has(qr)) bilder.set(qr, await doc.embedPng(await QRCode.toDataURL(qr, { margin: 0, width: 420, errorCorrectionLevel: 'M' })))
    // Hochkant steht der Code unten, sonst rechts
    const hoch = H > W, seite = qr ? (hoch ? Math.min(W - 2 * rand, H * .45) : Math.min(H - 2 * rand, W * .36)) : 0, luft = qr ? 2.5 * MM : 0
    const breite = W - 2 * rand - (hoch ? 0 : seite + luft), hoehe = H - 2 * rand - (hoch ? seite + luft : 0)
    const einheit = Math.min(hoehe / zeilen.reduce((s, z) => s + z.g * 1.2, 0), 26)
    for (let n = 0; n < anzahl; n++) {
      const p = doc.addPage([W, H])
      let y = H - rand
      for (const z of zeilen) {
        const font = z.fett ? fb : fn, r = passend(z.t, font, einheit * z.g, breite, Math.min(einheit * z.g, 5))
        y -= einheit * z.g * 1.2
        p.drawText(r.t, { x: rand, y: y + einheit * z.g * .28, size: r.size, font, color: rgb(0, 0, 0) })
      }
      if (qr) p.drawImage(bilder.get(qr), { x: hoch ? (W - seite) / 2 : W - rand - seite, y: hoch ? rand : (H - seite) / 2, width: seite, height: seite })
    }
  }
  return doc.save()
}
