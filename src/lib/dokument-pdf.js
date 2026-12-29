import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { dataUrlBytes } from './dataurl.js'
import { datum, datumZeit, eur, num } from './format.js'
import { TANK } from './leihwagen.js'
import { passend, san, umbrechen } from './pdftext.js'

const MM = 72 / 25.4
const W = 210 * MM, H = 297 * MM, L = 20 * MM, R = W - 20 * MM
const grau = rgb(0.42, 0.45, 0.5), schwarz = rgb(0.1, 0.12, 0.15), linie = rgb(0.8, 0.82, 0.85)

/** Kleines Blatt-Gerüst: Kopf der Werkstatt, Fließtext mit Umbruch, Seitenzahlen */
async function blatt(F, titel, unterzeile) {
  const doc = await PDFDocument.create()
  const fn = await doc.embedFont(StandardFonts.Helvetica), fb = await doc.embedFont(StandardFonts.HelveticaBold)
  doc.setTitle(san(titel)); doc.setAuthor(san(F?.name || '')); doc.setProducer('Werkstatt-App')
  let page, y
  const neueSeite = () => {
    page = doc.addPage([W, H]); y = H - 18 * MM
    const wer = passend(F?.name || '', fb, 11, R - L); page.drawText(wer.t, { x: L, y, size: wer.size, font: fb, color: schwarz })
    const wo = passend([F?.strasse, [F?.plz, F?.ort].filter(Boolean).join(' '), F?.telefon && `Tel. ${F.telefon}`, F?.email].filter(Boolean).join(' · '), fn, 8.5, R - L); page.drawText(wo.t, { x: L, y: y - 13, size: wo.size, font: fn, color: grau })
    y -= 30; page.drawLine({ start: { x: L, y }, end: { x: R, y }, thickness: 0.6, color: linie }); y -= 20
  }
  const platz = (h) => { if (y - h < 22 * MM) neueSeite() }
  const text = (t, { size = 10, fett = false, color = schwarz, abstand = 4 } = {}) => {
    const font = fett ? fb : fn
    for (const absatz of san(t).split('\n')) {
      for (const z of umbrechen(absatz, font, size, R - L)) { platz(size + 4); page.drawText(z, { x: L, y, size, font, color }); y -= size + 4 }
      y -= abstand
    }
  }
  const ueberschrift = (t) => { platz(42); y -= 6; page.drawText(san(t), { x: L, y, size: 11.5, font: fb, color: schwarz }); y -= 17 }
  const paare = (liste) => {
    const bw = (R - L) / 2
    const kuerzen = (s, max) => { let t = san(s); while (t.length > 1 && fb.widthOfTextAtSize(t, 9.5) > max) t = t.slice(0, -2) + '…'; return t }
    const l = liste.filter(Boolean)
    const breit = l.filter((x) => x[2])
    for (const [k, v] of breit) { platz(15); l.splice(l.findIndex((x) => x[0] === k), 1); page.drawText(san(k), { x: L, y, size: 8.5, font: fn, color: grau }); page.drawText(kuerzen(v || '–', R - L - 30 * MM), { x: L + 30 * MM, y, size: 9.5, font: fb, color: schwarz }); y -= 15 }
    for (let i = 0; i < l.length; i += 2) {
      platz(15)
      l.slice(i, i + 2).forEach(([k, v], j) => { page.drawText(san(k), { x: L + j * bw, y, size: 8.5, font: fn, color: grau }); page.drawText(kuerzen(v || '–', bw - 32 * MM), { x: L + j * bw + 30 * MM, y, size: 9.5, font: fb, color: schwarz }) })
      y -= 15
    }
    y -= 3
  }
  const unterschrift = async (bild, name, zeit, leer = 'Ort, Datum, Unterschrift') => {
    platz(36 * MM)
    if (bild) {
      const png = await doc.embedPng(dataUrlBytes(bild)); const s = Math.min((70 * MM) / png.width, (22 * MM) / png.height)
      page.drawImage(png, { x: L, y: y - png.height * s, width: png.width * s, height: png.height * s }); y -= png.height * s + 4
    } else y -= 20 * MM
    page.drawLine({ start: { x: L, y }, end: { x: L + 80 * MM, y }, thickness: 0.5, color: grau }); y -= 11
    page.drawText(san(bild ? `${name || ''} · ${datumZeit(zeit)}` : leer), { x: L, y, size: 8.5, font: fn, color: grau }); y -= 16
  }
  const bilder = async (fotos, label) => {
    const bw = (R - L - 6 * MM) / 2, bh = 60 * MM; let sp = 0, erste = true
    for (const f of fotos) {
      let img; try { img = f.bild.startsWith('data:image/png') ? await doc.embedPng(dataUrlBytes(f.bild)) : await doc.embedJpg(dataUrlBytes(f.bild)) } catch { continue }
      if (erste) { ueberschrift(label); erste = false }
      if (sp === 0) platz(bh + 6)
      const s = Math.min(bw / img.width, bh / img.height)
      page.drawImage(img, { x: L + sp * (bw + 6 * MM), y: y - img.height * s, width: img.width * s, height: img.height * s })
      sp = 1 - sp; if (sp === 0) y -= bh + 8
    }
    if (sp === 1) y -= bh + 8
  }
  const fertig = () => {
    const s = doc.getPages()
    s.forEach((p, i) => p.drawText(san(`${titel} · Seite ${i + 1} von ${s.length}`), { x: L, y: 10 * MM, size: 8, font: fn, color: grau }))
    return doc.save()
  }
  neueSeite()
  text(titel, { size: 16, fett: true, abstand: 2 })
  if (unterzeile) text(unterzeile, { size: 9.5, color: grau, abstand: 4 })
  return { text, ueberschrift, paare, unterschrift, bilder, fertig }
}

const abschnitte = (b, t) => { for (const z of String(t || '').split('\n')) { if (z.startsWith('## ')) b.ueberschrift(z.slice(3)); else if (z.trim()) b.text(z) } }

/** Dokument (Abtretung, Kostenübernahme …): d = Zeile aus `dokument`, mitUnterschrift = Feld zeigen */
export async function dokumentPdf({ F, d, mitUnterschrift }) {
  const b = await blatt(F, d.titel, `Stand ${datum(d.unterschrieben_am || d.erstellt_am)}${d.widerrufen_am ? ` · WIDERRUFEN am ${datum(d.widerrufen_am)}` : ''}`)
  abschnitte(b, d.text)
  if (mitUnterschrift || d.unterschrift) await b.unterschrift(d.unterschrift, d.unterschrift_name, d.unterschrieben_am)
  return b.fertig()
}

/** Leih-/Mietvertrag mit Übergabe- und Rückgabeprotokoll */
export async function leihvertragPdf({ F, v, fotos = [], kosten }) {
  const miete = v.art === 'miete'
  const K = v.stand?.kunde || v.kunde || {}, WG = v.stand?.wagen || v.leihwagen || {}
  const b = await blatt(F, `${miete ? 'Mietvertrag' : 'Leihvertrag'} Fahrzeug ${v.nummer}`, v.status === 'reserviert' ? 'Entwurf – noch nicht unterschrieben' : `ausgegeben ${datumZeit(v.ausgabe_am)}`)
  b.ueberschrift('Vertragspartner und Fahrzeug')
  b.paare([[miete ? 'Mieter' : 'Entleiher', K.anzeigename, true], ['Telefon', K.mobil || K.telefon], ['Anschrift', [K.strasse, [K.plz, K.ort].filter(Boolean).join(' ')].filter(Boolean).join(', '), true], ['Auftrag', v.auftrag?.auftragsnr],
    ['Fahrer', v.fahrer_name, true], ['Geburtsdatum', v.fahrer_geburtsdatum && datum(v.fahrer_geburtsdatum)], ['Führerschein-Nr.', v.fuehrerschein_nr], ['Original geprüft', v.fuehrerschein_geprueft_am && datumZeit(v.fuehrerschein_geprueft_am)],
    ['Kennzeichen', WG.kennzeichen], ['Fahrzeug', [WG.marke, WG.modell].filter(Boolean).join(' ')], ['FIN', WG.fin], ['Versicherung', WG.versicherung]])
  b.ueberschrift('Konditionen')
  b.paare([['Von', datumZeit(v.ausgabe_am || v.von)], ['Rückgabe bis', datumZeit(v.bis)], miete ? ['Miete je Tag', `${eur(v.tagessatz_brutto)} inkl. USt.`] : ['Entgelt', 'kostenlos'],
    ['Freikilometer', v.km_frei_tag == null ? 'unbegrenzt' : `${num(v.km_frei_tag)} km je Tag`], miete && v.km_frei_tag != null ? ['Mehrkilometer', `${eur(v.mehrkm_brutto)} je km`] : null,
    ['Kaution', Number(v.kaution) ? eur(v.kaution) : 'keine'], ['Selbstbeteiligung', v.selbstbeteiligung == null ? 'nicht vereinbart' : eur(v.selbstbeteiligung)], v.verlaengert_bis ? ['Verlängert bis', datumZeit(v.verlaengert_bis)] : null])
  b.ueberschrift('Zustand bei Übergabe')
  b.paare([['km-Stand', v.ausgabe_km == null ? '' : `${num(v.ausgabe_km)} km`], ['Tank', TANK[v.ausgabe_tank]]])
  b.text(`Schäden: ${v.ausgabe_schaeden || 'keine bekannt'}`)
  if (v.bedingungen) { b.ueberschrift('Bedingungen'); b.text(v.bedingungen, { size: 9, abstand: 2 }) }
  b.text('Ich habe das Fahrzeug im beschriebenen Zustand übernommen und bin mit den Bedingungen einverstanden.', { size: 9.5 })
  await b.unterschrift(v.unterschrift, v.unterschrift_name, v.ausgabe_am)
  if (v.status === 'zurueck') {
    b.ueberschrift('Rückgabeprotokoll')
    b.paare([['Zurück am', datumZeit(v.rueckgabe_am)], ['km-Stand', `${num(v.rueckgabe_km)} km`], ['Gefahren', `${num(v.rueckgabe_km - v.ausgabe_km)} km`], ['Tank', TANK[v.rueckgabe_tank]],
      kosten && miete ? ['Miete', `${kosten.tage} Tage = ${eur(kosten.miete_brutto)}`] : null, kosten && miete ? ['Mehrkilometer', `${num(kosten.mehr_km)} km = ${eur(kosten.mehrkm_brutto)}`] : null, kosten && miete ? ['Gesamt brutto', eur(kosten.gesamt_brutto)] : null])
    b.text(`Schäden bei Rückgabe: ${v.rueckgabe_schaeden || 'keine'}`)
    if (v.rueckgabe_unterschrift) await b.unterschrift(v.rueckgabe_unterschrift, v.rueckgabe_unterschrift_name, v.rueckgabe_am)
    else b.text('Rückgabe ohne Unterschrift des Kunden erfasst.', { size: 9, color: grau })
  }
  await b.bilder(fotos.filter((f) => f.phase === 'ausgabe'), 'Fotos bei Übergabe')
  await b.bilder(fotos.filter((f) => f.phase === 'rueckgabe'), 'Fotos bei Rückgabe')
  return b.fertig()
}

/** Auskunft nach Art. 15 DSGVO: Hinweise (Zweck, Dauer, Rechte …) und alle gespeicherten Angaben */
export async function auskunftPdf({ F, name, hinweise, abschnitte: teile }) {
  const b = await blatt(F, 'Auskunft über gespeicherte Daten', `${name} · erstellt am ${datum(new Date())} · Art. 15 DSGVO`)
  for (const [t, zeilen] of teile) { b.ueberschrift(t); for (const z of zeilen) b.text(z, { size: 9, abstand: 4 }) }
  for (const [t, x, wichtig] of hinweise) { b.ueberschrift(t); b.text(x, { size: 9, abstand: 2, fett: !!wichtig }) }
  return b.fertig()
}

/** Information für Mitarbeiter nach Art. 13 DSGVO zum Aushändigen, mit Zeile für den Empfang */
export async function mitarbeiterPdf({ F, abschnitte: teile }) {
  const b = await blatt(F, 'Datenschutz-Information für Mitarbeiter', `Art. 13 DSGVO · Stand ${datum(new Date())}`)
  for (const [t, x, wichtig] of teile) { b.ueberschrift(t); b.text(x, { size: 9.5, abstand: 2, fett: !!wichtig }) }
  b.ueberschrift('Erhalten')
  await b.unterschrift(null, null, null, 'Name, Datum, Unterschrift')
  return b.fertig()
}

/** Verzeichnis der Verarbeitungstätigkeiten nach Art. 30 DSGVO */
export async function verzeichnisPdf({ F, verzeichnis, massnahmen, fristen }) {
  const b = await blatt(F, 'Verzeichnis der Verarbeitungstätigkeiten', `Art. 30 DSGVO · Stand ${datum(new Date())} · Vorlage, vom Betrieb zu prüfen`)
  b.text([F?.inhaber || F?.geschaeftsfuehrer, F?.datenschutz_kontakt && `Kontakt für Datenschutz: ${F.datenschutz_kontakt}`].filter(Boolean).join('\n'))
  for (const v of verzeichnis) {
    b.ueberschrift(v.name)
    b.text([`Zweck: ${v.zweck}`, `Personen: ${v.personen}`, `Daten: ${v.daten}`, `Rechtsgrundlage: ${v.grundlage}`, `Empfänger: ${v.empfaenger}`, `Speicherdauer: ${v.dauer}`].join('\n'), { size: 9, abstand: 1 })
  }
  b.ueberschrift('Löschfristen'); b.text(fristen.join('\n'), { size: 9, abstand: 1 })
  b.ueberschrift('Technische und organisatorische Maßnahmen (Art. 32)'); b.text(massnahmen.map((m) => `• ${m}`).join('\n'), { size: 9, abstand: 1 })
  return b.fertig()
}
