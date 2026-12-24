import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { passend, umbrechen } from './pdftext.js'
import { num, zeitText } from './format.js'
import { PUNKTE, befundText, fertigeChecks, nachStufe } from './durchsicht.js'

const MM = 72 / 25.4, W = 210 * MM, H = 297 * MM, L = 18 * MM, BREITE = W - 36 * MM
const schwarz = rgb(.1, .12, .15), grau = rgb(.42, .45, .5), linie = rgb(.8, .82, .85)

/** Prüfbericht für den Kunden: nur was angekreuzt wurde, sonst nichts. d = { F: Firma, a: Auftrag, K: Kunde, FZ: Fahrzeug, check: Durchsicht } */
export async function pruefberichtPdf({ F, a, K, FZ, check }) {
  const doc = await PDFDocument.create(), fn = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold)
  const checks = fertigeChecks(check.punkte).map((c) => c.name)
  let page, y
  const seite = () => {
    page = doc.addPage([W, H]); y = H - 18 * MM
    zeile(F?.name, { size: 11, font: fb })
    zeile([F?.strasse, [F?.plz, F?.ort].filter(Boolean).join(' '), F?.telefon && `Tel. ${F.telefon}`].filter(Boolean).join(' · '), { size: 8.5, color: grau })
    y -= 2; page.drawLine({ start: { x: L, y }, end: { x: L + BREITE, y }, thickness: .6, color: linie }); y -= 20
  }
  const zeile = (t, { size = 10, font = fn, color = schwarz }) => { const r = passend(t || '', font, size, BREITE); page.drawText(r.t, { x: L, y, size: r.size, font, color }); y -= size + 4 }
  const text = (t, { size = 10, font = fn, color = schwarz, x = 0 } = {}) => { for (const z of umbrechen(t, font, size, BREITE - x)) { if (y < 22 * MM) seite(); page.drawText(z, { x: L + x, y, size, font, color }); y -= size + 3.5 } }
  const titel = (t) => { if (y < 45 * MM) seite(); y -= 8; text(t, { size: 12, font: fb }); y -= 2 }

  doc.setTitle(passend(`Prüfbericht ${FZ?.kennzeichen || a.auftragsnr}`, fn, 10, 1e4).t)
  seite()
  text('Prüfbericht', { size: 18, font: fb }); y -= 4
  if (checks.length) text(checks.join(', '), { size: 12, font: fb })
  y -= 4
  text([FZ?.kennzeichen, [FZ?.marke, FZ?.modell].filter(Boolean).join(' '), a.km_stand != null && `${num(a.km_stand)} km`].filter(Boolean).join(' · '), { font: fb })
  text([K?.anzeigename, `Auftrag ${a.auftragsnr}`, `geprüft am ${zeitText(check.geaendert_am, { day: '2-digit', month: '2-digit', year: 'numeric' })}`].filter(Boolean).join(' · '), { color: grau })
  for (const [s, t] of [['jetzt', 'Jetzt nötig'], ['bald', 'Bald nötig']]) {
    const l = nachStufe(check.punkte, s)
    if (!l.length) continue
    titel(`${t} (${l.length})`)
    for (const k of l) { text(befundText(k, check.punkte[k]), { font: fb }); text(PUNKTE[k].warum || 'Mit wenig Profil rutscht das Auto bei Nässe früher.', { color: grau, size: 9.5 }); y -= 4 }
  }
  const ok = nachStufe(check.punkte, 'ok')
  if (ok.length) { titel(`In Ordnung (${ok.length})`); text(ok.map((k) => befundText(k, check.punkte[k])).join(', ')) }
  y -= 10
  text('Sichtprüfung der genannten Punkte. Nicht genannte Punkte wurden nicht geprüft. Der Bericht ersetzt keine Hauptuntersuchung und ist kein Wertgutachten.', { size: 8.5, color: grau })
  return doc.save()
}
