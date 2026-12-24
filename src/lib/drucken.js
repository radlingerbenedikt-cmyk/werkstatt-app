import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

const oeffnen = (bytes) => pdfjs.getDocument({ data: bytes.slice(), isEvalSupported: false }).promise
/** Eine Seite als Bild, 300 dpi wie die Drucker */
async function alsBild(doc, nr) {
  const seite = await doc.getPage(nr), vp = seite.getViewport({ scale: 300 / 72 }), c = document.createElement('canvas')
  c.width = Math.round(vp.width); c.height = Math.round(vp.height)
  await seite.render({ canvas: c, viewport: vp }).promise
  return c.toDataURL('image/png')
}
export const pdfBild = async (bytes) => alsBild(await oeffnen(bytes), 1)

/** PDF direkt drucken, die Seite genau so groß wie das Etikett. Geht ohne neues Fenster, auch am Handy. */
export async function pdfDrucken(bytes, { b, h }) {
  const doc = await oeffnen(bytes)
  document.querySelectorAll('.druck-seiten').forEach((e) => e.remove())
  const kasten = document.createElement('div'), stil = document.createElement('style')
  kasten.className = 'druck-seiten'
  stil.textContent = `@page { size: ${b}mm ${h}mm; margin: 0; }
@media print { html, body { margin: 0 !important; padding: 0 !important; } body > *:not(.druck-seiten) { display: none !important; }
.druck-seiten, .druck-seiten * { visibility: visible !important; } .druck-seiten img { display: block; width: ${b}mm; height: ${h}mm; break-after: page; } .druck-seiten img:last-of-type { break-after: auto; } }
@media screen { .druck-seiten { display: none; } }`
  kasten.append(stil)
  for (let i = 1; i <= doc.numPages; i++) {
    const img = document.createElement('img')
    img.alt = ''; img.src = await alsBild(doc, i)
    await img.decode()
    kasten.append(img)
  }
  document.body.append(kasten)
  // Am Handy kommt print() sofort zurück: deshalb erst nach dem Drucken aufräumen
  window.addEventListener('afterprint', () => setTimeout(() => kasten.remove(), 1000), { once: true })
  window.print()
}
