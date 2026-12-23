import { isoDatum } from './format.js'

// Autos der Woche: Jeder offene Auftrag steht in genau einer von vier Spalten (reine Logik, testbar).
export const SPALTEN = { angebot: 'Braucht Angebot', kommt: 'Kommt bald', hof: 'Auf dem Hof', fertig: 'Fertig' }
export const TAGE = 7

/** Was auf dem Hof steht, zählt zum Hof, auch wenn noch ein Angebot fehlt */
export function spalte(a) {
  if (a.status === 'fertig') return 'fertig'
  if (a.status === 'in_arbeit' || a.da_seit || a.unterschrieben_am) return 'hof'
  return ['offen', 'verschickt'].includes(a.angebot) ? 'angebot' : 'kommt'
}

const TAG = 86400000
/** Ganze Kalendertage von b bis a in der Zeitzone der Werkstatt */
const tageVon = (a, b) => Math.round((Date.parse(isoDatum(new Date(a))) - Date.parse(isoDatum(new Date(b)))) / TAG)
const uhrzeit = (t) => new Date(t).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })
const seit = (n) => (n <= 0 ? 'heute' : n === 1 ? 'gestern' : `${n} Tagen`)

/** Aufteilen: spalten = was diese Woche zählt, spaeter = Termine danach, ohneAuto = z. B. Sammelaufträge */
export function aufteilen(auftraege, jetzt = Date.now()) {
  const spalten = Object.fromEntries(Object.keys(SPALTEN).map((k) => [k, []])), spaeter = [], ohneAuto = []
  for (const a of auftraege) {
    if (!a.fahrzeug_id && !a.termin && !a.angebot) { ohneAuto.push(a); continue }
    const s = spalte(a)
    if (s === 'kommt' && a.termin && tageVon(a.termin, jetzt) > TAGE) spaeter.push(a)
    else spalten[s].push(a)
  }
  const nach = (f) => (x, y) => String(f(x) || '').localeCompare(String(f(y) || ''))
  spalten.angebot.sort(nach((a) => (a.angebot === 'offen' ? '0' : '1') + a.annahme_am))
  spalten.kommt.sort(nach((a) => a.termin))   // ohne Termin zuerst: da fehlt noch etwas
  spalten.hof.sort(nach((a) => a.da_seit || a.unterschrieben_am || a.annahme_am))
  spalten.fertig.sort(nach((a) => a.fertig_am))
  spaeter.sort(nach((a) => a.termin))
  return { spalten, spaeter, ohneAuto }
}

/** Oben rechts auf der Karte: wann kommt es, wie lange steht es schon da? */
export function wann(a, jetzt = Date.now()) {
  const s = spalte(a)
  if (s === 'hof' || s === 'fertig') {
    const t = s === 'fertig' ? a.fertig_am : a.da_seit || a.unterschrieben_am
    return t ? `seit ${seit(tageVon(jetzt, t))}` : ''
  }
  if (!a.termin) return ''
  const n = tageVon(a.termin, jetzt), t = new Date(a.termin)
  const tag = n === 0 ? 'Heute' : n === 1 ? 'Morgen' : t.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'Europe/Berlin' })
  return `${tag} ${uhrzeit(a.termin)}`
}

/** Unten auf der Karte: was ist zu tun? eilt = fällt ins Auge, null = nichts */
export function hinweis(a, jetzt = Date.now()) {
  const s = spalte(a)
  if (s === 'fertig') return a.benachrichtigt_am ? { text: 'Wartet auf Abholung' } : { text: 'Kunde weiß noch nicht Bescheid', eilt: true }
  if (a.angebot === 'offen') return { text: 'Angebot schreiben', eilt: true }
  if (a.angebot === 'verschickt') {
    const n = a.angebot_am ? tageVon(jetzt, a.angebot_am) : 0
    return n >= 3 ? { text: `Seit ${n} Tagen keine Antwort`, eilt: true } : { text: 'Wartet auf Antwort des Kunden' }
  }
  if (s === 'hof') return a.status === 'in_arbeit' ? { text: 'In Arbeit' } : { text: 'Noch nicht angefangen' }
  if (!a.termin) return { text: 'Termin fehlt', eilt: true }
  return tageVon(a.termin, jetzt) < 0 ? { text: 'Sollte schon da sein', eilt: true } : null   // Termin steht oben, sonst nichts zu tun
}

/** Karte in eine andere Spalte gezogen: null = nichts zu tun, { fehler } = geht nicht, sonst { upd } */
export function verschieben(a, ziel, jetzt = new Date().toISOString()) {
  const von = spalte(a)
  if (von === ziel) return null
  if (ziel === 'angebot') {
    if (von === 'fertig') return { fehler: 'Das Auto ist schon fertig. Für weitere Arbeiten im Auftrag „Freigabe anfragen“ benutzen.' }
    return a.angebot === 'offen' ? null : { upd: { angebot: 'offen', angebot_am: null } }
  }
  if (ziel === 'kommt') {
    if (von === 'angebot') return { upd: { angebot: 'zugesagt', angebot_am: jetzt } }
    if (a.unterschrieben_am) return { fehler: 'Das Auto ist schon angenommen und unterschrieben. Es steht auf dem Hof.' }
    return { upd: { status: 'angenommen', da_seit: null, fertig_am: null, benachrichtigt_am: null } }
  }
  // Zurück aus „Fertig“: Datum und „Kunde weiß Bescheid“ gelten dann nicht mehr
  if (ziel === 'hof') return { upd: von === 'fertig' ? { status: 'in_arbeit', fertig_am: null, benachrichtigt_am: null } : { da_seit: jetzt } }
  if (ziel === 'fertig') return { upd: { status: 'fertig', fertig_am: jetzt } }
  return null
}
