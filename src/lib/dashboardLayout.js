import { ROLLEN } from './rollen.js'

/** Selbst gebaute Übersicht: mehrere Ansichten, jede mit Bausteinen in wählbarer Größe (Raster mit 12 Spalten) */
export const GROESSEN = { 3: 'Klein', 6: 'Mittel', 12: 'Groß' }
const b = (name, g, gruppe) => ({ name, g, gruppe })
export const MODULES = {
  autos: b('Autos der Woche', 12, 'Arbeit'), stempel: b('Wer arbeitet gerade', 12, 'Arbeit'),
  heute: b('Heute zu tun', 12, 'Arbeit'), schnell: b('Schnellzugriffe', 12, 'Arbeit'), neues: b('Neuigkeiten', 6, 'Arbeit'), tickets: b('Tickets', 6, 'Arbeit'), termine: b('Termine heute', 6, 'Arbeit'),
  auftraege: b('Offene Aufträge', 6, 'Arbeit'), posteingang: b('Posteingang', 6, 'Arbeit'), lager: b('Nachbestellen', 6, 'Arbeit'), qualitaet: b('Qualitätsziele heute', 6, 'Arbeit'),
  rechnungen: b('Überfällige Rechnungen', 6, 'Geld'), tag: b('Tagescockpit', 12, 'Geld'), zahlen: b('Alle Kennzahlen', 12, 'Geld'), trend: b('Jahresverlauf', 12, 'Geld'), skonto: b('Skonto', 12, 'Geld'),
  hu: b('HU-Erinnerungen', 6, 'Kunden'), reifen: b('Reifenangebote', 12, 'Kunden'),
  kz_umsatz: b('Umsatz im Monat', 3, 'Einzelne Zahl'), kz_ertrag: b('Rohertrag im Monat', 3, 'Einzelne Zahl'), kz_op: b('Offene Posten', 3, 'Einzelne Zahl'), kz_koop: b('Kooperation', 3, 'Einzelne Zahl'), kz_lager: b('Lagerwert', 3, 'Einzelne Zahl'),
  kz_mahn: b('Mahnungen fällig', 3, 'Einzelne Zahl'), kz_skonto: b('Skonto möglich', 3, 'Einzelne Zahl'), kz_erinnern: b('Kunden erinnern', 3, 'Einzelne Zahl'), kz_stunde: b('€ je Stunde', 3, 'Einzelne Zahl'), kz_bank: b('Offene Bankumsätze', 3, 'Einzelne Zahl'),
  notiz: b('Notizzettel', 6, 'Eigenes'),
}
/** Tabellen brauchen Platz, der Rest passt auch in ein Viertel */
const SCHMAL = new Set(['notiz', 'neues', 'tickets', 'termine', 'posteingang', 'qualitaet'])
export const groessenFuer = (id) => Object.entries(GROESSEN).map(([g, n]) => [Number(g), n]).filter(([g]) => g > 3 || artVon(id)?.startsWith('kz_') || SCHMAL.has(artVon(id)))
const eigen = (o, k) => typeof k === 'string' && Object.hasOwn(o, k)
/** Notizzettel gibt es mehrfach: notiz-1, notiz-2 … */
export const artVon = (id) => (/^notiz-\d{1,3}$/.test(id) ? 'notiz' : eigen(MODULES, id) && id !== 'notiz' ? id : null)

export const PRESETS = {
  standard: ['Standard', ['heute', 'termine', 'autos']],
  mechaniker: ['Mechaniker', ['schnell', 'autos', 'heute']],
  auswertung: ['Auswertung', ['stempel', 'tag', 'zahlen', 'trend', 'rechnungen', 'hu', 'lager']],
  alles: ['Alles auf einer Seite', ['autos', 'stempel', 'schnell', 'heute', 'neues', 'tickets', 'rechnungen', 'tag', 'trend', 'zahlen', 'hu', 'lager']],
  werkstatt: ['Werkstatt', ['autos', 'schnell', 'heute', 'termine', 'tickets', 'lager', 'hu']],
  buero: ['Büro', ['heute', 'posteingang', 'neues', 'rechnungen', 'tickets', 'skonto', 'kz_op', 'kz_mahn', 'kz_bank', 'kz_skonto']],
  unternehmer: ['Chef', ['autos', 'stempel', 'kz_umsatz', 'kz_ertrag', 'kz_op', 'kz_stunde', 'heute', 'tag', 'trend', 'rechnungen', 'tickets']],
  leer: ['Leer', []],
}
/** „Heute zu tun“ steht neben den Terminen, sonst über die ganze Breite */
export const vorlage = (name) => { const l = (PRESETS[name] || PRESETS.standard)[1]; return l.map((id) => ({ id, g: id === 'heute' && l[1] === 'termine' ? 6 : MODULES[id].g })) }

export function bausteine(l) {
  const da = new Set()
  return (Array.isArray(l) ? l : []).filter((x) => x && artVon(x.id) && !da.has(x.id) && da.add(x.id)).slice(0, 40)
    .map((x) => ({ id: x.id, g: groessenFuer(x.id).some(([g]) => g === Number(x.g)) ? Number(x.g) : MODULES[artVon(x.id)].g, ...(artVon(x.id) === 'notiz' ? { t: String(x.t ?? '').slice(0, 2000) } : {}) }))
}
/** Vorn nur, was heute zählt. Zahlen und Auswertungen liegen eine Ebene tiefer */
export function standardStand(rolle = 'chef') {
  const { start, zweite } = ROLLEN[rolle]
  return { v: 2, z: 0, aktiv: 'a1', ansichten: [{ id: 'a1', name: 'Übersicht', b: vorlage(start) }, ...(zweite ? [{ id: 'a2', name: 'Auswertung', b: vorlage(zweite) }] : [])] }
}
export function normalisieren(s) {
  const da = new Set()
  const ansichten = (Array.isArray(s?.ansichten) ? s.ansichten : []).filter((a) => a && typeof a.id === 'string' && /^a\d{1,4}$/.test(a.id) && !da.has(a.id) && da.add(a.id)).slice(0, 8)
    .map((a) => ({ id: a.id, name: String(a.name || '').slice(0, 40) || 'Ansicht', b: bausteine(a.b) }))
  if (!ansichten.length) return standardStand()
  return { v: 2, z: Number(s.z) || 0, aktiv: da.has(s.aktiv) && ansichten.some((a) => a.id === s.aktiv) ? s.aktiv : ansichten[0].id, ansichten }
}
/** Bisherige Einstellung (nur Reihenfolge, nur auf dem Gerät) übernehmen */
export function ausAlt(l) {
  if (!Array.isArray(l)) return standardStand()
  const s = standardStand()
  s.ansichten.length = 1
  s.ansichten[0].b = bausteine(['schnell', 'heute', ...l].map((id) => ({ id })))
  return s
}
export function lesen(storage, neu, alt) {
  try { const s = storage.getItem(neu); if (s) return normalisieren(JSON.parse(s)) } catch { /* beschädigt */ }
  try { const s = storage.getItem(alt); if (s) return ausAlt(JSON.parse(s)) } catch { /* beschädigt */ }
  return standardStand()
}

/** Baustein vor/hinter einen anderen setzen; neu aus der Auswahl oder verschoben. ziel null = ans Ende */
export function setzen(l, id, ziel, nach = false) {
  if (!artVon(id) || id === ziel) return l
  const x = l.find((y) => y.id === id) || { id, g: MODULES[artVon(id)].g, ...(artVon(id) === 'notiz' ? { t: '' } : {}) }
  const r = l.filter((y) => y.id !== id), i = r.findIndex((y) => y.id === ziel)
  r.splice(i < 0 ? r.length : i + (nach ? 1 : 0), 0, x)
  return r
}
export function schieben(l, id, delta) {
  const i = l.findIndex((x) => x.id === id), j = i + delta
  if (i < 0 || j < 0 || j >= l.length) return l
  const r = [...l]; [r[i], r[j]] = [r[j], r[i]]
  return r
}
const freieNr = (ids, vor) => { let n = 1; while (ids.includes(vor + n)) n++; return vor + n }
export const neueNotiz = (l) => freieNr(l.map((x) => x.id), 'notiz-')
export const neueAnsicht = (s, name, art) => { const id = freieNr(s.ansichten.map((a) => a.id), 'a'); return { ...s, aktiv: id, ansichten: [...s.ansichten, { id, name: name.slice(0, 40), b: vorlage(art) }] } }
