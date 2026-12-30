import { code128Zeichnen } from './code128.js'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { TANK, ja, zustandErfasst } from './annahme-werte.js'
import { kontaktText } from './kontakt.js'
import { passend, san, umbrechen } from './pdftext.js'
import { zeitText } from './format.js'
import { dataUrlBytes } from './dataurl.js'
import { WIDERSPRUCH_HINWEIS } from './werbung.js'
import { befundText, bruttoAus, nachStufe } from './durchsicht.js'

const MM = 72 / 25.4
const W = 210 * MM
const H = 297 * MM
const L = 18 * MM
const R = W - 18 * MM
const grau = rgb(0.42, 0.45, 0.5)
const schwarz = rgb(0.1, 0.12, 0.15)
const linie = rgb(0.8, 0.82, 0.85)
const akzent = rgb(0.91, 0.35, 0.05)

const eur = (n) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(n)
const datZeit = (d) => (d ? zeitText(d, { dateStyle: 'medium', timeStyle: 'short' }) : '')


/**
 * Annahmeprotokoll / Auftragsbestätigung als PDF.
 * d = { F: firma, a: auftrag, K: kunde, FZ: fahrzeug|null, fotos: [{art, bild, notiz}], check: Durchsicht|null, satz: MwSt. in Prozent }
 */
export async function annahmePdf({ F, a, K, FZ, fotos = [], check = null, satz = 19 }) {
  const doc = await PDFDocument.create()
  const fn = await doc.embedFont(StandardFonts.Helvetica)
  const fb = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle(san(`Fahrzeugannahme ${a.auftragsnr}`))
  doc.setAuthor(san(F?.name || ''))
  doc.setProducer('Werkstatt-App')

  let page
  let y
  const neueSeite = () => {
    page = doc.addPage([W, H])
    y = H - 18 * MM
    const wer = passend(F?.name || '', fb, 11, R - L); page.drawText(wer.t, { x: L, y, size: wer.size, font: fb, color: schwarz })
    const kopf = [F?.strasse, [F?.plz, F?.ort].filter(Boolean).join(' '), F?.telefon && `Tel. ${F.telefon}`].filter(Boolean).join(' · ')
    const wo = passend(kopf, fn, 8.5, R - L)
    page.drawText(wo.t, { x: L, y: y - 13, size: wo.size, font: fn, color: grau })
    y -= 30
    page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.6, color: linie })
    y -= 16
  }
  const platz = (h) => { if (y - h < 20 * MM) neueSeite() }
  const text = (t, { x = L, size = 9.5, font = fn, color = schwarz, breite = R - L } = {}) => {
    for (const z of umbrechen(t, font, size, breite)) { platz(size + 4); page.drawText(z, { x, y, size, font, color }); y -= size + 3.5 }
  }
  const ueberschrift = (t) => { platz(30); y -= 6; page.drawText(san(t), { x: L, y, size: 10.5, font: fb, color: akzent }); y -= 15 }
  const tabelle = (paare, spalten = 2) => {
    const bw = (R - L) / spalten
    for (let i = 0; i < paare.length; i += spalten) {
      // Nichts kürzen: Der Kunde unterschreibt das hier. Lange Angaben laufen in die nächste Zeile.
      const reihe = paare.slice(i, i + spalten).map(([k, v]) => [k, umbrechen(String(v ?? '–'), fb, 9.5, bw - 32 * MM)])
      const hoch = Math.max(...reihe.map(([, z]) => z.length)) * 11.5 + 2.5
      platz(hoch)
      reihe.forEach(([k, z], j) => {
        page.drawText(san(k), { x: L + j * bw, y, size: 8.5, font: fn, color: grau })
        z.forEach((t, n) => page.drawText(t, { x: L + j * bw + 30 * MM, y: y - n * 11.5, size: 9.5, font: fb, color: schwarz }))
      })
      y -= hoch
    }
  }

  neueSeite()
  page.drawText('Fahrzeugannahme / Auftragsbestätigung', { x: L, y, size: 16, font: fb, color: schwarz })
  // Zum Scannen in der Halle: ordnet Arbeiten und Teile diesem Auftrag zu
  if (/^[ -~]+$/.test(a.auftragsnr || '')) code128Zeichnen(page, a.auftragsnr, { x: R - 46 * MM, y: y - 15, breite: 46 * MM, hoehe: 8 * MM, color: schwarz })
  y -= 18
  page.drawText(san(`Auftrag ${a.auftragsnr} · angenommen ${datZeit(a.annahme_am)}`), { x: L, y, size: 9.5, font: fn, color: grau })
  y -= 10

  ueberschrift('Kunde & Fahrzeug')
  tabelle([
    ['Kunde', `${K.anzeigename} (${K.kundennr})`], ['Telefon', K.mobil || K.telefon || '–'],
    ['Kennzeichen', FZ?.kennzeichen || '–'], ['Fahrzeug', [FZ?.marke, FZ?.modell].filter(Boolean).join(' ') || '–'],
    ['FIN', FZ?.fin || '–'], ['km-Stand', a.km_stand != null ? new Intl.NumberFormat('de-DE').format(a.km_stand) + ' km' : '–'],
  ])

  ueberschrift('Zustand bei Annahme')
  const erfasst = zustandErfasst(a, fotos)
  if (!erfasst) {
    text('Der Zustand des Fahrzeugs wurde bei der Annahme nicht aufgenommen.', { color: grau })
    if (a.schluessel_fach) text(`Schlüssel: Fach ${a.schluessel_fach}`)
  } else tabelle([
    ['Tank', a.tank != null ? TANK[a.tank] : '–'], ['Warnleuchten', a.warnleuchten?.length ? a.warnleuchten.join(', ') : 'keine'],
    ['Schlüssel', a.schluessel_fach ? `Fach ${a.schluessel_fach}` : '–'], ['Felgenschloss', ja(a.felgenschloss)],
    ['Serviceheft', ja(a.serviceheft)], ['Wertsachen', a.wertsachen || 'keine angegeben'],
  ])
  const schaeden = fotos.filter((f) => f.art === 'schaden')
  if (schaeden.length) {
    y -= 2
    text('Vorschäden:', { font: fb, size: 9.5 })
    schaeden.forEach((s, i) => text(`${i + 1}. ${s.notiz || 'siehe Foto'}`, { x: L + 4 * MM }))
  } else if (erfasst) {
    text('Keine Vorschäden festgestellt.', { color: grau })
  }

  if (check && Object.keys(check.punkte || {}).length) {
    ueberschrift('Durchsicht')
    const zeile = (s, titel) => { const l = nachStufe(check.punkte, s); if (l.length) text(`${titel}: ${l.map((k) => befundText(k, check.punkte[k])).join('; ')}`) }
    zeile('jetzt', 'Jetzt nötig')
    zeile('bald', 'Bald nötig')
    zeile('ok', 'In Ordnung')
    text('Sichtprüfung der genannten Punkte bei der Annahme. Sie ersetzt keine Hauptuntersuchung; nicht genannte Punkte wurden nicht geprüft.', { size: 8.5, color: grau })
  }

  ueberschrift('Auftrag')
  text(a.kundenwunsch || '–')
  const angebote = (antwort, titel) => { const l = (check?.angebote || []).filter((x) => antwort.includes(x.antwort)); if (l.length) { y -= 2; text(titel, { font: fb }); for (const x of l) text(`${x.text}${x.netto != null ? `: ${eur(bruttoAus(x.netto, satz))}${satz ? ' inkl. MwSt.' : ''}` : ''}`, { x: L + 4 * MM }) } }
  angebote(['ja'], 'Zusätzlich beauftragt:')
  angebote(['spaeter', 'offen'], 'Empfohlen, noch nicht entschieden:')
  angebote(['nein'], 'Empfohlen, vom Kunden nicht gewünscht:')
  y -= 4
  tabelle([
    ['Kostengrenze', a.kostengrenze != null ? `bis ${eur(a.kostengrenze)} netto freigegeben` : 'keine – Rücksprache bei Mehrkosten'],
    ['Abholung', a.abholung ? datZeit(a.abholung) : 'nach Absprache'],
    ['Kontakt per', kontaktText(a.kontakt_weg) || 'Anruf'],
  ], 1)
  text('Arbeiten über die Kostengrenze hinaus führen wir nur nach Ihrer Freigabe (Anruf oder Freigabe-Link) aus.', { size: 8.5, color: grau })

  ueberschrift('Unterschrift')
  text((erfasst ? 'Ich erteile den Auftrag wie oben beschrieben und bestätige den festgehaltenen Zustand des Fahrzeugs einschließlich der Vorschäden. ' : 'Ich erteile den Auftrag wie oben beschrieben. ') + 'Meine Daten und die Fotos werden zur Abwicklung des Auftrags gespeichert.', { size: 8.5 })
  if (K?.email && K.erinnerung_ok !== false) text(WIDERSPRUCH_HINWEIS, { size: 8, color: grau })
  if (a.unterschrift) {
    platz(32 * MM)
    const png = await doc.embedPng(dataUrlBytes(a.unterschrift))
    const s = Math.min((70 * MM) / png.width, (22 * MM) / png.height)
    page.drawImage(png, { x: L, y: y - png.height * s, width: png.width * s, height: png.height * s })
    y -= png.height * s + 4
    page.drawLine({ start: { x: L, y }, end: { x: L + 75 * MM, y }, thickness: 0.5, color: grau })
    y -= 11
    page.drawText(san(`${a.unterschrift_name || ''} · ${datZeit(a.unterschrieben_am)}`), { x: L, y, size: 8.5, font: fn, color: grau })
    y -= 12
  } else {
    text('(noch nicht unterschrieben)', { color: grau })
  }

  const bilder = fotos.filter((f) => f.bild && ['annahme', 'schaden', 'tacho'].includes(f.art))
  if (bilder.length) {
    neueSeite()
    page.drawText('Fotos bei Annahme', { x: L, y, size: 13, font: fb, color: schwarz })
    y -= 16
    const bw = (R - L - 6 * MM) / 2
    const bh = 62 * MM
    let sp = 0
    let n = 0
    for (const f of bilder) {
      if (sp === 0) platz(bh + 14)
      let img = null
      try { img = await doc.embedJpg(dataUrlBytes(f.bild)) } catch { img = null }
      if (!img) continue
      const s = Math.min(bw / img.width, bh / img.height)
      const x = L + sp * (bw + 6 * MM)
      page.drawImage(img, { x, y: y - img.height * s, width: img.width * s, height: img.height * s })
      const label = f.art === 'schaden' ? `Schaden ${schaeden.indexOf(f) + 1}${f.notiz ? ': ' + f.notiz : ''}` : f.art === 'tacho' ? 'Tacho' : (f.notiz || 'Annahme')
      const unter = passend(label, fn, 8, bw)
      page.drawText(unter.t, { x, y: y - bh - 10, size: unter.size, font: fn, color: grau })
      sp = 1 - sp
      if (sp === 0) y -= bh + 18
      n++
    }
    if (sp === 1 && n) y -= bh + 18
  }

  return doc.save()
}
