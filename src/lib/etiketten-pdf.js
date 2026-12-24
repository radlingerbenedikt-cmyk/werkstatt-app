import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import QRCode from 'qrcode'
import { A4, feldPlatz } from './etiketten.js'
import { passend, zeile as san } from './pdftext.js'

const MM = 72 / 25.4, SCHWARZ = rgb(0, 0, 0), WEISS = rgb(1, 1, 1)

/** Ein Etikett in das Feld ab x0/y0 (unten links) zeichnen */
function zeichnen(p, { zeilen, bild }, { x0, y0, W, H, randX, randY }, { fn, fb }) {
  // Hochkant steht der Code unten, sonst rechts
  const hoch = H > W, seite = bild ? (hoch ? Math.min(W - 2 * randX, H * .45) : Math.min(H - 2 * randY, W * .36)) : 0, luft = bild ? 2.5 * MM : 0
  const breite = W - 2 * randX - (hoch ? 0 : seite + luft), hoehe = H - 2 * randY - (hoch ? seite + luft : 0)
  const einheit = Math.min(hoehe / zeilen.reduce((s, z) => s + z.g * 1.2, 0), 26)
  let y = y0 + H - randY
  for (const z of zeilen) {
    const font = z.fett ? fb : fn, innen = z.balken ? MM : 0, r = passend(z.t, font, einheit * z.g * (z.balken ? .86 : 1), breite - 2 * innen, Math.min(einheit * z.g, 5))
    y -= einheit * z.g * 1.2
    if (z.balken) p.drawRectangle({ x: x0 + randX, y, width: breite, height: einheit * z.g * 1.2, color: SCHWARZ })
    p.drawText(r.t, { x: x0 + randX + innen, y: y + einheit * z.g * .28, size: r.size, font, color: z.balken ? WEISS : SCHWARZ })
  }
  if (bild) p.drawImage(bild, { x: x0 + (hoch ? (W - seite) / 2 : W - randX - seite), y: y0 + (hoch ? randY : (H - seite) / 2), width: seite, height: seite })
}

/** Rolle: eine Seite je Etikett, genau so groß wie die Rolle. Bogen: A4, ab dem ersten freien Feld (ab 1).
 *  einzeln: das Feld eines Bogens allein, für die Vorschau. Nur Schwarz: Thermodrucker können kein Grau. */
export async function etikettenPdf(etiketten, format, titel = 'Etiketten', { abFeld = 1, einzeln = false } = {}) {
  const doc = await PDFDocument.create(), schrift = { fn: await doc.embedFont(StandardFonts.Helvetica), fb: await doc.embedFont(StandardFonts.HelveticaBold) }
  doc.setTitle(san(titel))
  const W = format.b * MM, H = format.h * MM, o = format.bogen, bilder = new Map()
  // Bogen: Bürodrucker lassen am Blattrand rund 5 mm frei
  const randY = o ? 4 * MM : Math.min(2.5, format.h * .08) * MM, randX = o ? 5 * MM : randY
  let feld = o ? abFeld - 1 : 0, blatt = null
  for (const { zeilen, qr, anzahl = 1 } of etiketten) {
    if (qr && !bilder.has(qr)) bilder.set(qr, await doc.embedPng(await QRCode.toDataURL(qr, { margin: 0, width: 420, errorCorrectionLevel: 'M' })))
    for (let n = 0; n < anzahl; n++) {
      let x0 = 0, y0 = 0
      if (o && !einzeln) {
        const nr = feld++ % (o.spalten * o.reihen), pl = feldPlatz(o, nr)
        if (!blatt || !nr) blatt = doc.addPage([A4.b * MM, A4.h * MM])
        x0 = pl.x * MM; y0 = (A4.h - pl.y - o.h) * MM
      } else blatt = doc.addPage([W, H])
      zeichnen(blatt, { zeilen, bild: bilder.get(qr) }, { x0, y0, W, H, randX, randY }, schrift)
    }
  }
  return doc.save()
}
