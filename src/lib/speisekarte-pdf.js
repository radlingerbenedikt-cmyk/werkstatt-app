import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { code128Zeichnen, code128Breite } from './code128.js'
import { buehnenCode } from './speisekarte.js'
import { kapitelListe, preisOffen } from './speisekarte-liste.js'
import { bruttoAus } from './durchsicht.js'
import { passend, umbrechen, zeile as san } from './pdftext.js'

const MM = 72 / 25.4, W = 210 * MM, H = 297 * MM, L = 12 * MM, SPALTE = 90 * MM, LUECKE = 6 * MM
const druckbar = (s) => /^[ -~]{1,30}$/.test(s)
const schwarz = rgb(0, 0, 0), grau = rgb(.4, .4, .4)

/** Speisekarte (A4, zwei Spalten), Aufkleber für die Bühnen und auf Wunsch Lagerteile ohne eigenen Strichcode */
export async function speisekartePdf({ pakete = [], buehnen = [], artikel = [], firma }) {
  const doc = await PDFDocument.create(), fn = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle('Speisekarte')
  const kuerzen = (t, f, size, breite) => { let s = san(t); if (f.widthOfTextAtSize(s, size) <= breite) return s; while (s && f.widthOfTextAtSize(`${s}…`, size) > breite) s = s.slice(0, -1); return `${s}…` }
  /** 1 oder 2 Zeilen, damit lange Bezeichnungen lesbar bleiben */
  const umbruch = (t, f, size, breite) => {
    const w = san(t).split(/\s+/); let a = ''
    while (w.length && f.widthOfTextAtSize(`${a} ${w[0]}`.trim(), size) <= breite) a = `${a} ${w.shift()}`.trim()
    return a ? (w.length ? [a, kuerzen(w.join(' '), f, size, breite)] : [a]) : [kuerzen(t, f, size, breite)]
  }
  // Ein Strich mindestens 0,25 mm breit: Das lesen auch einfache Scanner
  const strich = (page, code, x, y, hoehe, max, modul = .33 * MM) => code128Zeichnen(page, code, { x, y, hoehe, breite: Math.min(max, code128Breite(code) * modul), color: schwarz })
  let page, y, sp
  const seite = (titel) => {
    page = doc.addPage([W, H]); sp = 0; y = H - 34 * MM
    page.drawText(san(titel), { x: L, y: H - 18 * MM, size: 20, font: fb })
    const u = passend([firma?.name, 'Erst Bühne oder Auftrag scannen, dann die Arbeiten.'].filter(Boolean).join(' · '), fn, 9, W - 2 * L)
    page.drawText(u.t, { x: L, y: H - 24 * MM, size: u.size, font: fn, color: grau })
  }
  const befehle = () => [['X-WEG', 'Letztes zurücknehmen'], ['X-ENDE', 'Auto fertig gescannt']].forEach(([c, t], i) => {
    const x = L + i * 68 * MM
    strich(page, c, x, 10 * MM, 9 * MM, 60 * MM); page.drawText(san(t), { x, y: 6 * MM, size: 8, font: fb })
  })
  const platz = (titel, hoch) => { if (y - hoch < 24 * MM) { if (sp === 0) { sp = 1; y = H - 34 * MM } else { befehle(); seite(titel) } } }
  const x0 = () => L + sp * (SPALTE + LUECKE)
  const ueberschrift = (titel, t) => { platz(titel, 34 * MM); const u = passend(t, fb, 12, SPALTE); page.drawText(u.t, { x: x0(), y: y - 4 * MM, size: u.size, font: fb }); y -= 8 * MM }
  const zeile = (titel, gross, name, code) => {
    platz(titel, 19 * MM)
    const x = x0(), tx = gross ? x + 17 * MM : x, breite = SPALTE - (tx - x)
    if (gross) page.drawText(gross, { x, y: y - 11 * MM, size: 26, font: fb })
    umbruch(name, fb, 9.5, breite).forEach((z, i, l) => page.drawText(z, { x: tx, y: y - (l.length > 1 ? 2.6 : 3.4) * MM - i * 3.7 * MM, size: 9.5, font: fb }))
    strich(page, code, tx, y - 16 * MM, 8.4 * MM, breite)
    page.drawLine({ start: { x, y: y - 18 * MM }, end: { x: x + SPALTE, y: y - 18 * MM }, thickness: .4, color: rgb(.8, .8, .8) })
    y -= 19 * MM
  }
  const mitNr = pakete.filter((p) => p.nr && p.aktiv !== false).sort((a, b) => a.nr - b.nr)
  if (mitNr.length) {
    seite('Speisekarte')
    for (const { titel, liste } of kapitelListe(mitNr)) { ueberschrift('Speisekarte', titel); liste.forEach((p) => zeile('Speisekarte', String(p.nr), p.name, `S-${p.nr}`)) }
    befehle()
  }
  const teile = artikel.filter((a) => druckbar(a.artikelnr))
  if (teile.length) { seite('Lagerteile'); teile.forEach((a) => zeile('Lagerteile', '', `${a.bezeichnung} (${a.artikelnr})`, a.artikelnr)); befehle() }
  if (buehnen.length) {
    const h = 62 * MM
    buehnen.forEach((b, i) => {
      if (i % 4 === 0) page = doc.addPage([W, H])
      const oben = H - 14 * MM - (i % 4) * (h + 5 * MM)
      page.drawRectangle({ x: L, y: oben - h, width: W - 2 * L, height: h, borderColor: rgb(.6, .6, .6), borderWidth: .8 })
      page.drawText(kuerzen(b.name, fb, 40, W - 2 * L - 16 * MM), { x: L + 8 * MM, y: oben - 18 * MM, size: 40, font: fb })
      strich(page, buehnenCode(b), L + 8 * MM, oben - 48 * MM, 22 * MM, 110 * MM, .7 * MM)
      page.drawText('Scannen, dann zählen alle Arbeiten zum Auto auf diesem Platz.', { x: L + 8 * MM, y: oben - 56 * MM, size: 10, font: fn, color: grau })
    })
    // Prüfcode: Y und Z verraten, ob der Scanner auf deutsche Tastatur eingestellt ist
    page = doc.addPage([W, H]); page.drawText('Scanner einrichten', { x: L, y: H - 18 * MM, size: 20, font: fb })
    ;['1. Scanner mit dem Computer, Tablet oder Handy verbinden (USB-Kabel, Bluetooth oder Funk-Empfänger).', '2. In der Anleitung des Scanners einstellen: Tastatur „Deutsch / Germany“ und „Enter nach dem Scan“.',
      '3. In der App „Scannen“ öffnen und diesen Code scannen. Die App sagt, ob alles stimmt:'].forEach((t, i) => page.drawText(san(t), { x: L, y: H - (32 + i * 7) * MM, size: 10.5, font: fn }))
    strich(page, 'X-PROBE-YZ', L, H - 72 * MM, 16 * MM, 100 * MM, .4 * MM)
  }
  if (!doc.getPageCount()) throw new Error('Nichts zum Drucken ausgewählt')
  return doc.save()
}

/** Karte für Kunden (A4): Nummer, Leistung, was drin ist, Preis inkl. MwSt. */
export async function kundenkartePdf({ pakete, firma }) {
  if (!pakete.length) throw new Error('Auf der Speisekarte steht noch nichts')
  const doc = await PDFDocument.create(), fn = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle('Werkstatt-Speisekarte')
  const klein = !!firma?.kleinunternehmer, rechts = W - L, xName = L + 13 * MM, breite = rechts - xName - 32 * MM
  const preis = (p) => (p.festpreis_netto == null || preisOffen(p) ? 'auf Anfrage' : `${bruttoAus(p.festpreis_netto, klein ? 0 : p.ust_satz).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+,)/g, '.')} €`)
  let page, y
  const seite = () => { page = doc.addPage([W, H]); y = H - 18 * MM }
  seite()
  page.drawText('Werkstatt-Speisekarte', { x: L, y, size: 24, font: fb }); y -= 7 * MM
  const u = passend([firma?.name, firma?.telefon].filter(Boolean).join(' · '), fn, 10, W - 2 * L); page.drawText(u.t, { x: L, y, size: u.size, font: fn, color: grau }); y -= 6 * MM
  page.drawText('Einfach Nummer sagen: „Einmal die 12 und die 21 bitte.“', { x: L, y, size: 10, font: fn }); y -= 9 * MM
  for (const { titel, liste } of kapitelListe(pakete)) {
    if (y < 40 * MM) seite()
    const t = passend(titel, fb, 13, W - 2 * L); page.drawText(t.t, { x: L, y, size: t.size, font: fb }); y -= 3 * MM
    page.drawLine({ start: { x: L, y }, end: { x: rechts, y }, thickness: .8, color: schwarz }); y -= 5 * MM
    for (const p of liste) {
      const name = umbrechen(p.name, fb, 10.5, breite), text = p.beschreibung ? umbrechen(p.beschreibung, fn, 9, breite) : [], hoch = (name.length * 4.4 + text.length * 3.9 + 2.4) * MM
      if (y - hoch < 16 * MM) seite()
      page.drawText(String(p.nr), { x: L, y, size: 13, font: fb })
      const pr = preis(p); page.drawText(pr, { x: rechts - fb.widthOfTextAtSize(pr, 10.5), y, size: 10.5, font: fb })
      name.forEach((z, i) => page.drawText(z, { x: xName, y: y - i * 4.4 * MM, size: 10.5, font: fb }))
      text.forEach((z, i) => page.drawText(z, { x: xName, y: y - (name.length * 4.4 + i * 3.9 - .4) * MM, size: 9, font: fn, color: grau }))
      y -= hoch
    }
    y -= 4 * MM
  }
  const unten = [klein ? 'Alle Preise in Euro. Keine Umsatzsteuer nach § 19 UStG.' : 'Alle Preise in Euro inklusive Mehrwertsteuer.', 'Der Preis hängt vom Fahrzeug ab. Vor Beginn bekommst du ein Angebot.', 'Finden wir unterwegs mehr, fragen wir erst und schrauben dann.', 'Kann Spuren von Öl, Bremsenreiniger und schlechten Witzen enthalten.']
  if (y - unten.length * 4.5 * MM < 12 * MM) seite()
  unten.forEach((z) => { page.drawText(z, { x: L, y, size: 9, font: fn, color: grau }); y -= 4.5 * MM })
  return doc.save()
}
