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

/** Vorschlag beim Gehen nach § 4 ArbZG: über 6 Stunden Arbeit 30 Minuten, über 9 Stunden 45. Nur ein Vorschlag, der Mitarbeiter bestätigt */
export const pauseVorschlag = (kommen, jetzt = Date.now()) => { const h = (jetzt - new Date(kommen)) / 3600000; return h > 9.5 ? '45' : h > 6 ? '30' : '0' }

const STD = 3600000
/**
 * Hinweise nach dem Arbeitszeitgesetz für Erwachsene: höchstens 10 Stunden am Tag (§ 3), Pausen (§ 4), 11 Stunden Ruhezeit (§ 5).
 * zeiten = alle Zeiten der Person, tag(kommen) = Kalendertag. Ergibt Map Tag → [Text]. Nur Hinweise, gesperrt wird nichts.
 * Lücken ab 15 Minuten zwischen zwei Zeiten zählen als Pause. Nach 11 Stunden Ruhe beginnt ein neuer Arbeitstag, so bleibt auch Arbeit über Mitternacht zusammen.
 */
export function arbzgHinweise(zeiten, tag) {
  const l = zeiten.filter((z) => z.gehen).map((z) => ({ von: +new Date(z.kommen), bis: +new Date(z.gehen), pause: Number(z.pause_min) || 0, tag: tag(z.kommen) })).sort((a, b) => a.von - b.von)
  const schichten = []
  for (const z of l) {
    const s = schichten.at(-1), luecke = s ? z.von - s.bis : Infinity
    if (s && (z.tag === s.tag || luecke < 4 * STD)) { s.arbeit += (z.bis - z.von) / 60000 - z.pause; s.pause += z.pause + (luecke >= 15 * 60000 ? luecke / 60000 : 0); s.bis = Math.max(s.bis, z.bis) }
    else schichten.push({ tag: z.tag, von: z.von, bis: z.bis, arbeit: (z.bis - z.von) / 60000 - z.pause, pause: z.pause, ruhe: luecke })
  }
  const m = new Map()
  for (const s of schichten) {
    const t = [], noetig = s.arbeit > 540 ? 45 : s.arbeit > 360 ? 30 : 0
    if (s.arbeit > 600) t.push('Mehr als 10 Stunden gearbeitet')
    if (Math.round(s.pause) < noetig) t.push(`Pause zu kurz, nötig sind ${noetig} Minuten`)
    if (s.ruhe < 11 * STD) t.push('Weniger als 11 Stunden Ruhe davor')
    if (t.length) m.set(s.tag, t)
  }
  return m
}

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
