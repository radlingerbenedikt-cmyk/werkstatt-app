// Etiketten: was darauf steht und wie groß sie sind. Das PDF macht etiketten-pdf.js.
import { leseFahrzeugCode } from './mobilepro.js'
import { datum as dt, num } from './format.js'
import { naechsteWartung } from './wartungsintervall.js'

/** [Breite, Höhe] in mm, gängige Rollen. „eigen“ für alles andere. */
export const FORMATE = [
  ['62x29', '62 × 29 mm'], ['57x32', '57 × 32 mm'], ['54x25', '54 × 25 mm'], ['89x36', '89 × 36 mm'],
  ['50x30', '50 × 30 mm'], ['70x50', '70 × 50 mm'], ['100x60', '100 × 60 mm'],
]
export function formatLesen(wert) {
  const m = /^\s*(\d{1,3})\s*[x×*]\s*(\d{1,3})\s*$/i.exec(String(wert || ''))
  if (!m) return null
  const b = Number(m[1]), h = Number(m[2])
  return b >= 25 && b <= 210 && h >= 15 && h <= 297 ? { b, h, wert: `${b}x${h}` } : null
}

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
  frei: { name: 'Freier Text' },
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

/** Zeilen fürs Etikett: t = Text, g = Größe im Verhältnis, fett */
export function zeilen(art, d) {
  const A = ARTEN[art], fuss = { t: [d.firma?.name, d.firma?.telefon].filter(Boolean).join(' · '), g: .7 }
  const stand = Number.isNaN(km(d.km)) || km(d.km) === '' ? '' : `${num(Number(km(d.km)))} km`
  let l
  if (art === 'frei') l = String(d.text || '').split('\n').slice(0, 8).map((t, i) => ({ t, g: i ? 1 : 1.4, fett: !i }))
  else if (art === 'auto') l = [{ t: d.kennzeichen || 'ohne Kennzeichen', g: 1.6, fett: true }, { t: d.auto, g: .9 }, { t: 'Beim nächsten Besuch scannen', g: .8 }, fuss]
  else if (art === 'schluessel') l = [{ t: d.kennzeichen || 'ohne Kennzeichen', g: 1.7, fett: true }, { t: d.fach ? `Fach ${d.fach}` : '', g: 1.3, fett: true }, { t: d.auto, g: .9 }, { t: d.auftragsnr, g: .9 }]
  else if (art === 'rad') l = [{ t: 'Radschrauben nachziehen', g: 1.2, fett: true }, { t: 'nach 50 bis 100 km', g: 1.2, fett: true }, { t: [dt(d.datum), stand].filter(Boolean).join(' · '), g: .9 }, { t: d.zusatz && `mit ${d.zusatz}`, g: .9 }, fuss]
  else {
    const n = naechster(d)
    l = [{ t: A.name, g: 1.4, fett: true }, { t: [dt(d.datum), stand].filter(Boolean).join(' · '), g: 1 }, { t: d.zusatz, g: .9 },
      ...(n ? [{ t: 'Nächstes Mal', g: .8 }, { t: [n.am && `${n.am.slice(5, 7)}/${n.am.slice(0, 4)}`, n.km && `${num(n.km)} km`].filter(Boolean).join(' oder '), g: 1.3, fett: true }] : []), fuss]
  }
  return l.filter((z) => z.t || art === 'frei')
}

/** Reifenlager: ein Etikett je Rad, passend für jede Rolle */
export const reifenZeilen = (e, { kunde, fahrzeug }) => [['VL', 'vorne links'], ['VR', 'vorne rechts'], ['HL', 'hinten links'], ['HR', 'hinten rechts']].map(([kurz, lang]) => ({
  qr: e.einlagerungsnr,
  zeilen: [{ t: [e.lagerplatz, kurz].filter(Boolean).join('  '), g: 1.6, fett: true }, { t: lang, g: .8 }, { t: fahrzeug?.kennzeichen, g: 1.1, fett: true }, { t: kunde?.anzeigename, g: .9 },
    { t: [e.dimension, { winter: 'Winter', sommer: 'Sommer', ganzjahr: 'Ganzjahr' }[e.saison]].filter(Boolean).join(' · '), g: .9 }, { t: e.einlagerungsnr, g: .7 }].filter((z) => z.t),
}))
