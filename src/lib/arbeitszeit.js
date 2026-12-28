// Arbeitszeitkonto und Abwesenheit (Migration 117). Reine Logik, testbar. Gerechnet wird in der Datenbank, hier nur Anzeige und Eingabe.
import { zahlLesen } from './zahl.js'

export const WOCHE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** 150 → „+2:30“, -45 → „−0:45“ */
export function saldoText(min) {
  const m = Math.round(Number(min) || 0), b = Math.abs(m)
  return `${m > 0 ? '+' : m < 0 ? '−' : ''}${Math.floor(b / 60)}:${String(b % 60).padStart(2, '0')}`
}

/** Sieben Felder → Sollstunden Montag bis Sonntag. Leer heißt frei */
export function wocheLesen(felder) {
  const l = WOCHE.map((t, i) => {
    const s = String(felder[i] ?? '').trim(), n = s ? zahlLesen(s) : 0
    if (!(n >= 0 && n <= 24)) throw new Error(`${t}: Bitte 0 bis 24 Stunden eintragen.`)
    return n
  })
  if (!l.some(Boolean)) throw new Error('Bitte mindestens an einem Tag Stunden eintragen.')
  return l
}
export const wochenstunden = (l) => (l || []).reduce((s, x) => s + Number(x), 0)

/** Vorschlag beim Gehen: Wer länger als sechs Stunden da war, hatte meist Pause. Nur ein Vorschlag, der Mitarbeiter bestätigt */
export const pauseVorschlag = (kommen, jetzt = Date.now()) => (jetzt - new Date(kommen) > 6 * 3600000 ? '30' : '0')

/** Monat als [erster Tag, letzter Tag]; um = -1 oder 1 blättert */
export function monat(iso, um = 0) {
  const [j, m] = iso.split('-').map(Number), tag = (d) => d.toISOString().slice(0, 10)
  return [tag(new Date(Date.UTC(j, m - 1 + um, 1))), tag(new Date(Date.UTC(j, m + um, 0)))]
}
export const summen = (tage) => tage.reduce((s, t) => ({ soll: s.soll + t.soll_min, ist: s.ist + t.ist_min }), { soll: 0, ist: 0 })

const wt = (iso, mitTag) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('de-DE', { timeZone: 'UTC', weekday: 'short', ...(mitTag ? { day: 'numeric', month: 'numeric' } : {}) })
/** Terminplan: [{ name, wann }]. Je Person eine Zeile, ohne Grund. Bei einem einzelnen Tag reicht der Name */
export function nichtDa(liste, von, bis) {
  const m = new Map()
  for (const a of liste) {
    if (a.bis < von || a.von > bis) continue
    const v = a.von < von ? von : a.von, b = a.bis > bis ? bis : a.bis, lang = von.slice(0, 7) !== bis.slice(0, 7) || Date.parse(bis) - Date.parse(von) > 6 * 86400000
    const wann = von === bis ? '' : v === von && b === bis ? 'ganze Zeit' : v === b ? wt(v, lang) : `${wt(v, lang)} – ${wt(b, lang)}`
    m.set(a.name, [...(m.get(a.name) || []), wann].filter(Boolean))
  }
  return [...m].map(([name, w]) => ({ name, wann: [...new Set(w)].join(', ') }))
}
