// Etiketten: was darauf steht und wie groß sie sind. Das PDF macht etiketten-pdf.js.
import { leseFahrzeugCode } from './mobilepro.js'
import { datum as dt, num } from './format.js'
import { naechsteWartung } from './wartungsintervall.js'

/** Rollen für Etikettendrucker, [Maß in mm, Beschriftung]. „eigen“ für alles andere. */
export const FORMATE = [
  ['62x29', '62 × 29 mm (Brother DK-11209)'], ['57x32', '57 × 32 mm (Dymo 11354)'], ['54x25', '54 × 25 mm (Dymo 11352)'], ['50x25', '50 × 25 mm'], ['50x30', '50 × 30 mm'], ['40x30', '40 × 30 mm'],
  ['89x36', '89 × 36 mm (Dymo 99012)'], ['89x28', '89 × 28 mm (Dymo 99010)'], ['90x29', '90 × 29 mm (Brother DK-11201)'], ['90x38', '90 × 38 mm (Brother DK-11208)'], ['70x50', '70 × 50 mm'], ['70x54', '70 × 54 mm (Dymo 99015)'],
  ['100x50', '100 × 50 mm'], ['100x60', '100 × 60 mm'], ['100x62', '100 × 62 mm (Brother DK-11202)'], ['101x54', '101 × 54 mm (Dymo 99014)'], ['100x150', '100 × 150 mm (Versandetikett)'],
]
/** A4-Bögen für den normalen Drucker. dx/dy: Abstand von Feld zu Feld; der Rand ergibt sich, weil die Felder mittig sitzen. */
export const BOEGEN = {
  'a4-24': { name: 'A4, 24 Stück, 70 × 37 mm', b: 70, h: 37, spalten: 3, reihen: 8, dx: 70, dy: 37 },
  'a4-21': { name: 'A4, 21 Stück, 63,5 × 38,1 mm', b: 63.5, h: 38.1, spalten: 3, reihen: 7, dx: 66.04, dy: 38.1 },
  'a4-14': { name: 'A4, 14 Stück, 99,1 × 38,1 mm', b: 99.1, h: 38.1, spalten: 2, reihen: 7, dx: 101.6, dy: 38.1 },
  'a4-8': { name: 'A4, 8 Stück, 99,1 × 67,7 mm', b: 99.1, h: 67.7, spalten: 2, reihen: 4, dx: 101.6, dy: 67.7 },
}
export const A4 = { b: 210, h: 297 }
/** Linke obere Ecke von Feld n (ab 0, zeilenweise) in mm */
export const feldPlatz = (o, n) => ({
  x: (A4.b - (o.spalten - 1) * o.dx - o.b) / 2 + (n % o.spalten) * o.dx,
  y: (A4.h - (o.reihen - 1) * o.dy - o.h) / 2 + Math.floor(n / o.spalten) * o.dy,
})
export function formatLesen(wert) {
  const bogen = Object.hasOwn(BOEGEN, wert) ? BOEGEN[wert] : null
  if (bogen) return { b: bogen.b, h: bogen.h, wert, bogen }
  const m = /^\s*(\d{1,3})\s*[x×*]\s*(\d{1,3})\s*$/i.exec(String(wert || ''))
  if (!m) return null
  const b = Number(m[1]), h = Number(m[2])
  return b >= 25 && b <= 210 && h >= 15 && h <= 297 ? { b, h, wert: `${b}x${h}` } : null
}

/** Gestaltung der Wartungszettel */
export const STILE = [['klassisch', 'Klassisch'], ['termin', 'Großer Termin'], ['balken', 'Schwarzer Kopf'], ['kurz', 'Kurz']]

/** wartung: hat Datum, km und den nächsten Termin. feld: die eine Zusatzangabe, die auf den Zettel gehört. */
export const ARTEN = {
  oel: { name: 'Ölwechsel', wartung: true, feld: 'Öl', beispiel: '5W-30 Longlife' },
  bremse: { name: 'Bremsflüssigkeit', wartung: true, feld: 'Sorte', beispiel: 'DOT 4' },
  kuehlmittel: { name: 'Kühlmittel', wartung: true, feld: 'Sorte / Frostschutz', beispiel: 'G12 evo, bis −30 °C' },
  klima: { name: 'Klimaservice', wartung: true, feld: 'Kältemittel / Menge', beispiel: 'R1234yf, 480 g' },
  getriebe: { name: 'Getriebeöl', wartung: true, feld: 'Öl', beispiel: 'ATF' },
  zahnriemen: { name: 'Zahnriemen', wartung: true, feld: 'Zusatz', beispiel: 'mit Wasserpumpe' },
  inspektion: { name: 'Inspektion', wartung: true, feld: 'Zusatz', beispiel: 'nach Herstellervorgabe' },
  batterie: { name: 'Batterie', wartung: true, feld: 'Batterie', beispiel: '70 Ah AGM' },
  rad: { name: 'Radschrauben nachziehen', feld: 'Drehmoment', beispiel: '120 Nm' },
  auto: { name: 'QR-Code fürs Auto' },
  schluessel: { name: 'Schlüsselanhänger' },
  frei: { name: 'Text und Vorlagen' },
}

/** Inhalt des QR-Codes im Auto: nur eine Kennung, keine Kundendaten. Kurz, damit er auch klein lesbar bleibt. */
export const fahrzeugCode = (id) => `F-${String(id).replace(/-/g, '').slice(0, 12).toUpperCase()}`
/** Kennung zurück in den Bereich, in dem die Fahrzeug-ID liegen muss */
export function fahrzeugBereich(code) {
  const alt = leseFahrzeugCode(code)   // Codes aus der Kundenakte bis Stand 536
  if (alt) return [alt, alt]
  const m = /^F-([0-9A-F]{8})([0-9A-F]{4})$/i.exec(String(code || ''))
  if (!m) return null
  const kopf = `${m[1]}-${m[2]}`.toLowerCase()
  return [`${kopf}-0000-0000-000000000000`, `${kopf}-ffff-ffff-ffffffffffff`]
}

const MUSTER = [
  ['oel', /öl-?\s?wechsel|motor(en)?öl|ölfilter|\b\d{1,2}W-?\d{2}\b/i], ['bremse', /bremsflüssigkeit|\bDOT\s?[345]/i], ['kuehlmittel', /kühlmittel|kühlflüssigkeit|frostschutz/i],
  ['klima', /klima(service|anlage|wartung)|kältemittel|R\s?134a|R\s?1234yf/i], ['getriebe', /getriebeöl|\bATF\b/i], ['zahnriemen', /zahnriemen|steuerriemen/i],
  ['inspektion', /inspektion/i], ['batterie', /batterie/i], ['rad', /räderwechsel|radwechsel|reifenwechsel|reifen.*montage/i],
]
/** Welche Zettel passen zu dem, was am Auto gemacht wurde? */
export const passende = (positionen = []) => MUSTER.filter(([, m]) => positionen.some((p) => m.test(p.bezeichnung || ''))).map(([k]) => k)
/** Ölsorte aus den Positionen, z. B. „5W-30“. Mehrere verschiedene: lieber nichts vorschlagen. */
export function oelsorte(positionen = []) {
  const s = new Set(positionen.flatMap((p) => [...String(p.bezeichnung || '').matchAll(/\b(\d{1,2})W-?(\d{2})\b/gi)].map((m) => `${m[1]}W-${m[2]}`)))
  return s.size === 1 ? [...s][0] : ''
}

const km = (v) => { const s = String(v ?? '').replace(/[.\s]/g, ''); return s === '' ? '' : /^\d{1,7}$/.test(s) ? s : NaN }
/** Nächster Termin aus den Angaben. Ohne Abstand: null. Bei Unsinn ein Fehler in Klartext. */
export function naechster({ datum, km: stand, monate, abstand }) {
  const k = km(stand), a = km(abstand), m = String(monate ?? '').trim()
  if (Number.isNaN(k)) throw new Error('Der km-Stand ist keine Zahl.')
  if (Number.isNaN(a)) throw new Error('Der Abstand in km ist keine Zahl.')
  if (!m && !a) return null
  if (a && k === '') throw new Error('Für „nächstes Mal in km“ fehlt der jetzige km-Stand.')
  const r = naechsteWartung(datum, k, m, a)
  return { am: r.p_faellig_am, km: r.p_faellig_km }
}

/** Platzhalter für freie Texte und eigene Vorlagen */
export const FELDER = {
  Kennzeichen: (d) => d.kennzeichen, Auto: (d) => d.auto, FIN: (d) => d.fin, Auftrag: (d) => d.auftragsnr, Fach: (d) => d.fach,
  Datum: (d) => dt(d.datum), km: (d) => (d.km && !Number.isNaN(km(d.km)) ? `${num(Number(km(d.km)))} km` : ''), Firma: (d) => d.firma?.name, Telefon: (d) => d.firma?.telefon,
}
const feldName = (n) => Object.keys(FELDER).find((k) => k.toLowerCase() === n.trim().toLowerCase())
/** Mitgelieferte Vorlagen; „#“ am Zeilenanfang macht die Zeile groß */
export const FERTIGE = [
  ['Kundeneigenes Teil', '# Kundeneigenes Teil\n{Kennzeichen}\n{Auftrag}\n{Datum}'], ['Altteil für Kunden', '# Altteil aufheben\n{Kennzeichen} {Auto}\n{Auftrag}\n{Datum}'],
  ['Bestelltes Teil', '# {Kennzeichen}\nBestelltes Teil\n{Auftrag}\nEingang: {Datum}'], ['Nicht starten', '# NICHT STARTEN\n# {Kennzeichen}\nGrund:\n{Datum}'],
  ['Räder im Auto', '# Räder im Kofferraum\n{Kennzeichen}\nRadschrauben und Schloss prüfen'], ['Regal / Kiste', '# Regal A1\nInhalt:'],
]
function freieZeilen(d) {
  const roh = String(d.text || '').split('\n').slice(0, 8), gross = roh.some((z) => /^#\s*\S/.test(z))
  return roh.map((z, i) => {
    let leer = false, voll = false
    const t = z.replace(/^#\s*/, '').replace(/\{([^{}]*)\}/g, (_, n) => {
      const k = feldName(n)
      if (!k) throw new Error(`Den Platzhalter {${n}} gibt es nicht. Möglich: ${Object.keys(FELDER).map((x) => `{${x}}`).join(' ')}`)
      const w = FELDER[k](d); if (w) voll = true; else leer = true
      return w || ''
    }).replace(/\s+$/, '')
    const kopf = gross ? /^#/.test(z) : !i
    return leer && !voll ? null : { t, g: kopf ? 1.4 : 1, fett: kopf }   // Zeile ohne Angabe fällt weg, statt halb dazustehen
  }).filter(Boolean)
}
/** Nach dem Druck: das nächste freie Feld auf dem angefangenen Bogen */
export const naechstesFeld = (o, ab, anzahl) => (ab - 1 + anzahl) % (o.spalten * o.reihen) + 1
/** Eigene Vorlage aus dem Gerätespeicher: nur, was wirklich passt */
export const vorlagenLesen = (l) => (Array.isArray(l) ? l : []).filter((v) => v && typeof v.name === 'string' && v.name.trim() && typeof v.text === 'string')
  .map((v) => ({ name: v.name.trim().slice(0, 40), text: v.text.slice(0, 400), qr: v.qr === true, format: formatLesen(v.format)?.wert || null }))

/** Zeilen fürs Etikett: t = Text, g = Größe im Verhältnis, fett */
export function zeilen(art, d, stil = 'klassisch') {
  const A = ARTEN[art], fuss = { t: [d.firma?.name, d.firma?.telefon].filter(Boolean).join(' · '), g: .7 }
  const stand = Number.isNaN(km(d.km)) || km(d.km) === '' ? '' : `${num(Number(km(d.km)))} km`
  let l
  if (art === 'frei') return freieZeilen(d)
  else if (art === 'auto') l = [{ t: d.kennzeichen || 'ohne Kennzeichen', g: 1.6, fett: true }, { t: d.auto, g: .9 }, { t: 'Beim nächsten Besuch scannen', g: .8 }, fuss]
  else if (art === 'schluessel') l = [{ t: d.kennzeichen || 'ohne Kennzeichen', g: 1.7, fett: true }, { t: d.fach ? `Fach ${d.fach}` : '', g: 1.3, fett: true }, { t: d.auto, g: .9 }, { t: d.auftragsnr, g: .9 }]
  else if (art === 'rad') l = [{ t: 'Radschrauben nachziehen', g: 1.2, fett: true }, { t: 'nach 50 bis 100 km', g: 1.2, fett: true }, { t: [dt(d.datum), stand].filter(Boolean).join(' · '), g: .9 }, { t: d.zusatz && `mit ${d.zusatz}`, g: .9 }, fuss]
  else {
    const n = naechster(d), monat = n?.am && `${n.am.slice(5, 7)}/${n.am.slice(0, 4)}`, naechsteKm = n?.km && `${num(n.km)} km`, heute = [dt(d.datum), stand].filter(Boolean).join(' · ')
    if (stil === 'termin' && n) l = [{ t: `${A.name} fällig`, g: 1, fett: true }, { t: monat, g: 1.9, fett: true }, { t: naechsteKm, g: monat ? 1.5 : 1.9, fett: true }, { t: `Zuletzt ${heute}`, g: .75 }, { t: d.zusatz, g: .75 }, fuss]
    else if (stil === 'kurz') l = [{ t: A.name, g: 1.3, fett: true }, { t: heute, g: 1.1 }, { t: n && `Nächstes: ${[monat, naechsteKm].filter(Boolean).join(' / ')}`, g: 1.1, fett: true }]
    else l = [{ t: A.name, g: 1.4, fett: true, balken: stil === 'balken' }, { t: heute, g: 1 }, { t: d.zusatz, g: .9 },
      ...(n ? [{ t: 'Nächstes Mal', g: .8 }, { t: [monat, naechsteKm].filter(Boolean).join(' oder '), g: 1.3, fett: true }] : []), fuss]
  }
  return l.filter((z) => z.t)
}

/** Reifenlager: ein Etikett je Rad, passend für jede Rolle */
export const reifenZeilen = (e, { kunde, fahrzeug }) => [['VL', 'vorne links'], ['VR', 'vorne rechts'], ['HL', 'hinten links'], ['HR', 'hinten rechts']].map(([kurz, lang]) => ({
  qr: e.einlagerungsnr,
  zeilen: [{ t: [e.lagerplatz, kurz].filter(Boolean).join('  '), g: 1.6, fett: true }, { t: lang, g: .8 }, { t: fahrzeug?.kennzeichen, g: 1.1, fett: true }, { t: kunde?.anzeigename, g: .9 },
    { t: [e.dimension, { winter: 'Winter', sommer: 'Sommer', ganzjahr: 'Ganzjahr' }[e.saison]].filter(Boolean).join(' · '), g: .9 }, { t: e.einlagerungsnr, g: .7 }].filter((z) => z.t),
}))
