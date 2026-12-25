import { randFrei, schraeglage, schriftHervorheben } from './schein-bild'
import { fehltWas, finBestaetigt, kennzeichenAus, luecken, ohneFeldnamen, scheinAusWoertern, vereinen } from './schein-lesen'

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

/** Ganzes Foto gedreht zeichnen, wie in der ersten Lesung (lange Seite = BREITE) */
function zeichnen(x, img, grad) {
  const r = grad * Math.PI / 180, co = Math.abs(Math.cos(r)), si = Math.abs(Math.sin(r)), bw = img.naturalWidth, bh = img.naturalHeight
  const gw = bw * co + bh * si, gh = bw * si + bh * co, f = BREITE / Math.max(gw, gh)
  x.translate(gw * f / 2, gh * f / 2); x.rotate(r); x.drawImage(img, -bw * f / 2, -bh * f / 2, bw * f, bh * f)
}
/** Bild gedreht (beliebiger Winkel) und fürs Lesen aufbereitet. teil: Ausschnitt { x0, y0, x1, y1 } der gedrehten Fläche (0…1), wird herangezoomt */
function gedreht(img, grad, teil = { x0: 0, y0: 0, x1: 1, y1: 1 }, ziel = BREITE) {
  const r = grad * Math.PI / 180, co = Math.abs(Math.cos(r)), si = Math.abs(Math.sin(r)), bw = img.naturalWidth, bh = img.naturalHeight
  const gw = bw * co + bh * si, gh = bw * si + bh * co
  const f = ziel / Math.max(gw * (teil.x1 - teil.x0), gh * (teil.y1 - teil.y0))
  const c = document.createElement('canvas')
  c.width = Math.round(gw * f * (teil.x1 - teil.x0)); c.height = Math.round(gh * f * (teil.y1 - teil.y0))
  const x = c.getContext('2d', { willReadFrequently: true })
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height)
  x.imageSmoothingQuality = 'high'
  x.translate(gw * f * (0.5 - teil.x0), gh * f * (0.5 - teil.y0)); x.rotate(r); x.drawImage(img, -bw * f / 2, -bh * f / 2, bw * f, bh * f)
  x.setTransform(1, 0, 0, 1, 0, 0)
  const d = x.getImageData(0, 0, c.width, c.height)
  schriftHervorheben(d.data, c.width, c.height)
  x.putImageData(d, 0, 0)
  return c
}
function neigung(img) {
  const c = gedreht(img, 0, undefined, 1200)
  return schraeglage(c.getContext('2d').getImageData(0, 0, c.width, c.height).data, c.width, c.height)
}

async function lesen(w, c, art = '11') {
  await w.setParameters({ tessedit_pageseg_mode: art, tessedit_char_whitelist: '', user_defined_dpi: '300' })
  const { data } = await w.recognize(c, {}, { blocks: true, text: false })
  const woerter = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((x) => ({ text: x.text, conf: x.confidence, ...x.bbox })))))
  return { c, woerter, r: scheinAusWoertern(woerter) }
}
async function stelleLesen(w, c, { x0, y0, x1, y1 }, art, zeichen) {
  const left = Math.max(0, Math.round(x0)), top = Math.max(0, Math.round(y0))
  const width = Math.min(c.width - left, Math.round(x1 - left)), height = Math.min(c.height - top, Math.round(y1 - top))
  if (width < 20 || height < 20) return ''
  await w.setParameters({ tessedit_pageseg_mode: art, tessedit_char_whitelist: zeichen })
  return (await w.recognize(c, { rectangle: { left, top, width, height } })).data.text || ''
}
const gut = ({ r }) => (r.gefunden ? Object.keys(r.roh).length - r.unsicher.length / 2 : -1)

/** Wo auf dem Bild steht der Schein? Fläche der sicher gelesenen Wörter mit Rand; null, wenn er das Bild schon füllt */
function scheinFlaeche({ c, woerter }) {
  const g = woerter.filter((x) => x.conf > 60 && x.text.replace(/[^A-Z0-9ÄÖÜ]/gi, '').length >= 3)
  if (g.length < 12) return null
  const lage = (l, p) => l.sort((a, b) => a - b)[Math.round((l.length - 1) * p)]
  const rand = Math.max(c.width, c.height) * 0.05
  const t = {
    x0: Math.max(0, (lage(g.map((x) => x.x0), 0.01) - rand) / c.width), x1: Math.min(1, (lage(g.map((x) => x.x1), 0.99) + rand) / c.width),
    y0: Math.max(0, (lage(g.map((x) => x.y0), 0.01) - rand) / c.height), y1: Math.min(1, (lage(g.map((x) => x.y1), 0.99) + rand) / c.height),
  }
  return Math.max((t.x1 - t.x0) * c.width, (t.y1 - t.y0) * c.height) < Math.max(c.width, c.height) * 0.85 ? t : null
}

/** Die Feldnamen sind winzig. Wo einer fehlt, die Stelle vor dem Wert dreifach vergrößert untereinanderlegen und in einem Zug lesen */
async function feldnamenNachlesen(w, img, grad, e) {
  const stellen = ohneFeldnamen(e.woerter, e.r.mass)
  if (!stellen.length) return e
  const z = 3, rand = 24, b = Math.ceil(Math.max(...stellen.map((s) => s.x1 - s.x0)) * z), h = Math.ceil((stellen[0].y1 - stellen[0].y0) * z)
  const c = document.createElement('canvas')
  c.width = b + rand * 2; c.height = (h + rand) * stellen.length + rand
  const x = c.getContext('2d', { willReadFrequently: true })
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'
  const oben = (i) => rand + i * (h + rand)
  stellen.forEach((s, i) => {
    const b = Math.floor((s.x1 - s.x0) * z)
    x.save(); x.beginPath(); x.rect(rand, oben(i), b, h); x.clip()
    x.translate(rand - s.x0 * z, oben(i) - s.y0 * z); x.scale(z, z); zeichnen(x, img, grad)
    x.restore()
    // Jeden Schnipsel für sich aufbereiten, sonst färben die weißen Zwischenräume seine Ränder grau
    const d = x.getImageData(rand, oben(i), b, h)
    x.putImageData(new ImageData(randFrei(schriftHervorheben(d.data, b, h), b, h), b, h), rand, oben(i))
  })
  const neu = (await lesen(w, c, '6')).woerter.flatMap((a) => {
    const i = Math.floor(((a.y0 + a.y1) / 2 - rand / 2) / (h + rand)), s = stellen[i]
    return s ? [{ ...a, x0: s.x0 + (a.x0 - rand) / z, x1: s.x0 + (a.x1 - rand) / z, y0: s.y0 + (a.y0 - oben(i)) / z, y1: s.y0 + (a.y1 - oben(i)) / z }] : []
  })
  const woerter = [...e.woerter, ...neu], r2 = scheinAusWoertern(woerter)
  return r2.gefunden ? { ...e, woerter, r: r2 } : e
}

export async function scheinLesen(dataUrl) {
  const img = new Image()
  await new Promise((ok, nein) => { img.onload = ok; img.onerror = () => nein(new Error('Bild konnte nicht gelesen werden')); img.src = dataUrl })
  const w = await holeLeser()
  try {
    const schief = neigung(img)
    for (const viertel of [0, 90, 270, 180]) {
      const grad = viertel - schief
      let e = await lesen(w, gedreht(img, grad))
      if (!e.r.gefunden) continue
      // Schein heranzoomen, etwas größer nochmal lesen und beide Ergebnisse abgleichen: Zufallsfehler fallen so auf
      const flaeche = scheinFlaeche(e)
      e = await feldnamenNachlesen(w, img, grad, e)
      const zwei = await lesen(w, gedreht(img, grad + 0.3, flaeche || undefined, BREITE * 1.2))
      if (zwei.r.gefunden) { const [a, b] = gut(zwei) > gut(e) ? [zwei, e] : [e, zwei]; e = { ...a, r: vereinen(a.r, b.r) } }
      // Je nach Gerät fällt mal dieses, mal jenes Feld durch: Fehlt etwas, das auf jedem Schein steht, noch einmal etwas anders gedreht und größer lesen
      for (const [dreh, groesse, felder] of [[-0.3, 1.1], [0.15, 1.35, ['kennzeichen', 'fin']]]) {
        if (!fehltWas(e.r, felder)) continue
        const mehr = await lesen(w, gedreht(img, grad + dreh, flaeche || undefined, BREITE * groesse))
        if (mehr.r.gefunden) e = { ...e, r: luecken(e.r, mehr.r) }
      }
      const { c, r } = e
      if (r.finZeile) {
        // Prüfziffer (einzelnes Zeichen) übersehen: nur diese Zeile nochmal lesen
        const fin = finBestaetigt(await stelleLesen(w, c, r.finZeile, '7', 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789'))
        if (fin) { r.roh.fin = fin; r.unsicher = r.unsicher.filter((k) => k !== 'fin') }
      }
      // Kennzeichen immer gezielt gegenlesen: die Gesamtlesung schneidet den ersten Buchstaben gern ab („S-AB“ statt „TS-AB“)
      const kz = (await stelleLesen(w, c, r.kzStelle, '6', '')).split('\n').map((z) => kennzeichenAus(z.trim().replace(/^\S\s+(?=\S+[-–\s])/, '')) || kennzeichenAus(z.trim())).find(Boolean)     // „A“ davor ist der Feldname
      const bisher = r.roh.kennzeichen || ''
      if (kz && kz !== bisher) { r.roh.kennzeichen = kz.endsWith(bisher) ? kz : bisher; r.unsicher = [...r.unsicher.filter((k) => k !== 'kennzeichen'), 'kennzeichen'] }
      return r
    }
  } finally { gleichBeenden() }
  throw new Error('Fahrzeugschein nicht lesbar. Bitte ganz aufklappen, flach hinlegen und die Vorderseite ohne Schatten formatfüllend fotografieren.')
}
