import { schriftHervorheben } from './schein-bild'
import { finBestaetigt, scheinAusWoertern } from './schein-lesen'

/** Fahrzeugschein auf dem Gerät lesen: kein KI-Dienst, kein Netz nötig (Dateien in public/ocr, einmal geladen). */
const BREITE = 3000
let leser = null, ende = null

async function holeLeser() {
  clearTimeout(ende)
  leser ||= (async () => {
    const { createWorker } = (await import('../vendor/tesseract.esm.min.js')).default
    const ort = new URL('./ocr/v1/', document.baseURI).href
    let kaputt
    const abbruch = new Promise((_, nein) => { kaputt = nein })
    // Ohne errorHandler bliebe ein Ladefehler still hängen
    const w = await Promise.race([createWorker('deu', 1, { workerPath: ort + 'worker.js', corePath: ort + 'tesseract-core-simd-lstm.wasm.js', langPath: ort.slice(0, -1), workerBlobURL: false, cacheMethod: 'none', errorHandler: (e) => kaputt(new Error(String(e))) }), abbruch])
    abbruch.catch(() => {})
    return w
  })().catch((e) => { leser = null; console.error(e); throw new Error('Die Texterkennung konnte nicht geladen werden. Beim ersten Mal braucht sie Internet.') })
  return leser
}
// Speicher am Tablet wieder freigeben, wenn eine Minute nichts gelesen wird
function gleichBeenden() {
  clearTimeout(ende)
  ende = setTimeout(() => { const alt = leser; leser = null; alt?.then((w) => w.terminate()).catch(() => {}) }, 60000)
}

function gedreht(img, grad) {
  const quer = grad % 180 !== 0, f = BREITE / Math.max(img.naturalWidth, img.naturalHeight)
  const b = Math.round(img.naturalWidth * f), h = Math.round(img.naturalHeight * f)
  const c = document.createElement('canvas')
  c.width = quer ? h : b; c.height = quer ? b : h
  const x = c.getContext('2d', { willReadFrequently: true })
  x.imageSmoothingQuality = 'high'
  x.translate(c.width / 2, c.height / 2); x.rotate(grad * Math.PI / 180); x.drawImage(img, -b / 2, -h / 2, b, h)
  x.setTransform(1, 0, 0, 1, 0, 0)
  const d = x.getImageData(0, 0, c.width, c.height)
  schriftHervorheben(d.data, c.width, c.height)
  x.putImageData(d, 0, 0)
  return c
}

export async function scheinLesen(dataUrl) {
  const img = new Image()
  await new Promise((ok, nein) => { img.onload = ok; img.onerror = () => nein(new Error('Bild konnte nicht gelesen werden')); img.src = dataUrl })
  const w = await holeLeser()
  try {
    for (const grad of [0, 90, 270, 180]) {
      const c = gedreht(img, grad)
      await w.setParameters({ tessedit_pageseg_mode: '11', tessedit_char_whitelist: '', user_defined_dpi: '300' })
      const { data } = await w.recognize(c, {}, { blocks: true, text: false })
      const woerter = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((x) => ({ text: x.text, conf: x.confidence, ...x.bbox })))))
      const r = scheinAusWoertern(woerter)
      if (!r.gefunden) continue
      if (r.finZeile) {
        // Prüfziffer (einzelnes Zeichen) übersehen: nur diese Zeile nochmal lesen
        const { x0, y0, x1, y1 } = r.finZeile, left = Math.max(0, Math.round(x0)), top = Math.max(0, Math.round(y0))
        await w.setParameters({ tessedit_pageseg_mode: '7', tessedit_char_whitelist: 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789' })
        const z = await w.recognize(c, { rectangle: { left, top, width: Math.min(c.width - left, Math.round(x1 - x0)), height: Math.min(c.height - top, Math.round(y1 - y0)) } })
        const fin = finBestaetigt(z.data.text)
        if (fin) { r.roh.fin = fin; r.unsicher = r.unsicher.filter((k) => k !== 'fin') }
      }
      return r
    }
  } finally { gleichBeenden() }
  throw new Error('Fahrzeugschein nicht lesbar. Bitte ganz aufklappen, flach hinlegen und die Vorderseite ohne Schatten formatfüllend fotografieren.')
}
