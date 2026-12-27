import { ausLokal, isoDatum, lokalInput } from './format.js'
// Kalendertage in Berlin, nicht 24-Stunden-Intervalle.
export const tagStart = d => new Date(ausLokal(`${isoDatum(new Date(d))}T00:00`))
export function plusTage(d, n) {
  const x = new Date(`${isoDatum(new Date(d))}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return new Date(ausLokal(`${x.toISOString().slice(0, 10)}T00:00`))
}
export const wochentag = d => new Date(`${isoDatum(new Date(d))}T12:00:00Z`).getUTCDay()
export const minutenAmTag = d => { const [h,m] = lokalInput(d).slice(11).split(':').map(Number); return h*60+m }
export function zeitAmTag(d, min) {
  const x = new Date(`${isoDatum(new Date(d))}T00:00:00Z`)
  x.setUTCMinutes(min)
  return new Date(ausLokal(x.toISOString().slice(0,16)))
}

export const montag = d => plusTage(d, -((wochentag(d) + 6) % 7))
export const monatsErster = d => tagStart(`${isoDatum(new Date(d)).slice(0, 7)}-01T12:00:00Z`)
/** n Monate weiter, immer auf den Ersten */
export function plusMonate(d, n) {
  const [j, m] = isoDatum(new Date(d)).split('-').map(Number)
  return tagStart(new Date(Date.UTC(j, m - 1 + n, 1, 12)))
}
/** ISO-Kalenderwoche */
export function kalenderwoche(d) {
  const x = new Date(`${isoDatum(new Date(d))}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + 4 - (x.getUTCDay() || 7))
  return Math.floor((x - Date.UTC(x.getUTCFullYear(), 0, 1)) / 86400000 / 7) + 1
}

/** Zeitraum einer Ansicht: von (einschließlich) bis (ausschließlich) */
export function zeitraum(ansicht, tag) {
  if (ansicht === 'woche') return { von: montag(tag), bis: plusTage(montag(tag), 7) }
  if (ansicht === 'agenda') return { von: tag, bis: plusTage(tag, 14) }
  if (ansicht === 'monat') { const letzter = plusTage(plusMonate(tag, 1), -1); return { von: montag(monatsErster(tag)), bis: plusTage(montag(letzter), 7) } }
  return { von: tag, bis: plusTage(tag, 1) }
}
export const blaettern = (ansicht, tag, richtung) => ansicht === 'monat' ? plusMonate(tag, richtung) : plusTage(tag, richtung * ({ woche: 7, agenda: 14 }[ansicht] || 1))

const FEST = { '01-01': 'Neujahr', '01-06': 'Hl. Drei Könige', '05-01': 'Tag der Arbeit', '08-15': 'Mariä Himmelfahrt', '10-03': 'Tag der Dt. Einheit', '11-01': 'Allerheiligen', '12-25': '1. Weihnachtstag', '12-26': '2. Weihnachtstag' }
const NACH_OSTERN = { [-2]: 'Karfreitag', 1: 'Ostermontag', 39: 'Christi Himmelfahrt', 50: 'Pfingstmontag', 60: 'Fronleichnam' }
/** Ostersonntag (Gauß/Meeus) als Tageszahl seit 1970 */
function ostern(j) {
  const a = j % 19, b = Math.floor(j / 100), c = j % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114
  return Date.UTC(j, Math.floor(n / 31) - 1, (n % 31) + 1) / 86400000
}
/** Feiertag in Bayern oder '' */
export function feiertag(d) {
  const iso = isoDatum(new Date(d))
  return FEST[iso.slice(5)] || NACH_OSTERN[Date.parse(`${iso}T00:00:00Z`) / 86400000 - ostern(Number(iso.slice(0, 4)))] || ''
}

/** Alles, was im Kalender steht, als einheitliche Einträge – nach Uhrzeit sortiert, gruppiert je Tag (YYYY-MM-DD) */
export function eintraegeJeTag({ auftraege = [], anfragen = [], leih = [], abholungen = [], google = [] }, von, bis) {
  const l = []
  const neu = (art, id, zeit, titel, sub, daten) => {
    const t = new Date(zeit)
    if (zeit && t >= von && t < bis) l.push({ art, schluessel: `${art}-${id}`, zeit: t, titel, sub: sub || '', daten })
  }
  for (const a of auftraege) neu('termin', a.id, a.termin, a.fahrzeug?.kennzeichen || a.kunde?.anzeigename || a.auftragsnr, (a.kundenwunsch || '').split('\n')[0], a)
  for (const t of anfragen) neu('anfrage', t.id, t.start, t.kennzeichen || t.name, t.leistung, t)
  for (const v of leih) {
    const wagen = v.leihwagen?.kennzeichen || 'Leihwagen'
    if (v.status === 'reserviert') neu('ausgabe', v.id, v.von, wagen, `Leihwagen an ${v.kunde?.anzeigename || 'Kunde'}`, v)
    if (['reserviert', 'ausgegeben'].includes(v.status)) neu('rueckgabe', v.id, v.verlaengert_bis || v.bis, wagen, `Leihwagen zurück von ${v.kunde?.anzeigename || 'Kunde'}`, v)
  }
  for (const a of abholungen) neu('abholung', a.id, a.abholung, a.fahrzeug?.kennzeichen || a.auftragsnr, `Abholung ${a.kunde?.anzeigename || ''}`.trim(), a)
  // Google: ein Eintrag je Tag, den der Termin berührt
  for (const t of google) {
    const start = new Date(t.start), ende = new Date(t.ende)
    for (let d = tagStart(start < von ? von : start), erster = true; d < bis && (erster || d < ende); d = plusTage(d, 1), erster = false) {
      const morgen = plusTage(d, 1)
      l.push({ art: 'google', schluessel: `google-${t.id}-${isoDatum(d)}`, zeit: start > d ? start : d, ende: ende < morgen ? ende : morgen, ganz: t.ganztags || (start <= d && ende >= morgen), titel: t.titel, sub: t.ort || '', daten: t })
    }
  }
  l.sort((x, y) => x.zeit - y.zeit || x.schluessel.localeCompare(y.schluessel))
  const tage = {}
  for (const e of l) (tage[isoDatum(e.zeit)] ||= []).push(e)
  return tage
}

/** Auslastung eines Tages in Prozent (0–100), null = geschlossen */
export function auslastung(auftraege, tag, zeiten, plaetze) {
  const z = zeiten?.[String(((wochentag(tag) + 6) % 7) + 1)]
  if (!z || feiertag(tag)) return null
  const min = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m }
  const kap = (min(z[1]) - min(z[0])) * plaetze, iso = isoDatum(tag)
  const last = auftraege.filter((a) => a.termin && isoDatum(new Date(a.termin)) === iso).reduce((s, a) => s + Number(a.dauer_min || 60), 0)
  return kap > 0 ? Math.min(100, Math.round((last / kap) * 100)) : 0
}

/** Gleichzeitige Termine nebeneinander stellen: { id: [Bahn, Anzahl der Bahnen] } */
export function bahnen(termine) {
  const erg = {}
  let gruppe = [], ende = -Infinity, frei = []
  const schluss = () => { gruppe.forEach((id) => { erg[id][1] = frei.length }); gruppe = []; frei = [] }
  for (const t of [...termine].sort((a, b) => a.von - b.von || b.bis - a.bis)) {
    if (t.von >= ende) { schluss(); ende = -Infinity }
    let i = frei.findIndex((x) => x <= t.von)
    if (i < 0) i = frei.length
    frei[i] = t.bis; ende = Math.max(ende, t.bis)
    erg[t.id] = [i, 1]; gruppe.push(t.id)
  }
  schluss()
  return erg
}

/** Mögliche Uhrzeiten eines Tages; belegt = auf demselben Platz steht dann schon ein anderes Auto */
export function uhrzeiten({ zeiten, raster = 30, dauer = 60, belegt = [] }) {
  const min = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m }
  const a = zeiten ? min(zeiten[0]) : 480, b = zeiten ? min(zeiten[1]) : 1020, l = []
  for (let m = a; m < b; m += raster) l.push({ min: m, belegt: belegt.some((x) => x.von < m + dauer && m < x.bis) })
  return l
}
