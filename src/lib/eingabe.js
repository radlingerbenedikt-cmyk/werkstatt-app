// Freie Eingabe für Datum, Monat, FIN und Bankdaten. Gespeichert wird immer „2026-11-30“.
import { isoDatum } from './format.js'
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/
const jahr4 = (j, heute) => { if (j.length === 4) return Number(j); const n = 2000 + Number(j); return n > Number(heute.slice(0, 4)) + 10 ? n - 100 : n }
const iso = (j, m, t) => {
  if (j < 1900 || j > 2099) return null
  const d = new Date(Date.UTC(j, m - 1, t))
  return d.getUTCFullYear() === j && d.getUTCMonth() === m - 1 && d.getUTCDate() === t ? d.toISOString().slice(0, 10) : null
}
export const istDatum = (v) => { const m = ISO.exec(String(v ?? '')); return !!m && !!iso(+m[1], +m[2], +m[3]) }

/** „1.3.18“, „010318“, „01032018“, „1/3/2018“ → „2018-03-01“; leer → '', unlesbar → null */
export function datumLesen(text, heute = isoDatum()) {
  const s = String(text ?? '').trim()
  if (!s) return ''
  if (ISO.test(s)) return istDatum(s) ? s : null
  const m = /^(\d{1,2})[./\-\s]+(\d{1,2})[./\-\s]+(\d{2}|\d{4})$/.exec(s) || /^(\d{2})(\d{2})(\d{2}|\d{4})$/.exec(s)
  return m ? iso(jahr4(m[3], heute), +m[2], +m[1]) : null
}
/** „11/26“, „1126“, „11.2026“, auch ein volles Datum → letzter Tag des Monats, denn die HU gilt bis Monatsende */
export function monatLesen(text, heute = isoDatum()) {
  const s = String(text ?? '').trim()
  if (!s) return ''
  const m = /^(\d{1,2})[./\-\s]+(\d{2}|\d{4})$/.exec(s) || /^(\d{2})(\d{2}|\d{4})$/.exec(s)
  let j, mo
  if (m) { j = jahr4(m[2], heute); mo = +m[1] } else {
    const k = /^(\d{4})-(\d{2})$/.exec(s), d = k ? iso(+k[1], +k[2], 1) : datumLesen(s, heute)
    if (!d) return null
    j = +d.slice(0, 4); mo = +d.slice(5, 7)
  }
  return mo >= 1 && mo <= 12 ? iso(j, mo, new Date(Date.UTC(j, mo, 0)).getUTCDate()) : null
}
export const datumText = (v) => { const m = ISO.exec(String(v ?? '').slice(0, 10)); return m ? `${m[3]}.${m[2]}.${m[1]}` : String(v ?? '') }
export const monatText = (v) => { const m = ISO.exec(String(v ?? '').slice(0, 10)); return m ? `${m[2]}/${m[1]}` : String(v ?? '') }
/** Vor dem Speichern: Unlesbares melden statt verschlucken */
export function datumPflicht(v, name) { if (v && !istDatum(String(v).slice(0, 10))) throw new Error(`${name}: „${v}“ ist kein Datum.`); return v || null }
/** HU-Monat vorbei? Sie gilt bis zum letzten Tag des Monats, auch bei alten Einträgen mit genauem Tag */
export const huVorbei = (v, heute = isoDatum()) => !!v && String(v).slice(0, 7) < heute.slice(0, 7)

/* ---------- Fahrgestellnummer ---------- */
const WERT = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }
export const finKern = (v) => String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
/** Prüfziffer aus Feld 3 des Fahrzeugscheins (nicht Stelle 9 der FIN): Gewichte von rechts 2–10, dann 2–9, Rest durch 11, 10 = X */
export function finPruefziffer(fin) {
  const s = finKern(fin)
  if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(s)) return null
  const rest = [...s].reverse().reduce((n, c, i) => n + (WERT[c] ?? Number(c)) * (i % 9 + 2), 0) % 11
  return rest === 10 ? 'X' : String(rest)
}
/** Kurzer Hinweis unter dem Feld */
export function finHinweis(fin) {
  const s = finKern(fin)
  if (!s) return ''
  if (/[IOQ]/.test(s)) return 'I, O und Q gibt es in einer FIN nicht. Meist ist 1 oder 0 gemeint.'
  if (s.length !== 17) return s.length < 17 ? `noch ${17 - s.length} Zeichen` : `${s.length - 17} Zeichen zu viel`
  return `Prüfziffer ${finPruefziffer(s)}: muss im Fahrzeugschein in Feld 3 stehen`
}

/* ---------- Bank ---------- */
/** „DE12345…“ → „DE12 3456 …“. Was keine IBAN sein kann, bleibt unverändert */
export function ibanText(v) {
  const s = String(v ?? '').replace(/\s/g, '').toUpperCase()
  return /^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(s) ? s.replace(/(.{4})(?=.)/g, '$1 ') : String(v ?? '')
}
export const bicText = (v) => String(v ?? '').replace(/\s/g, '').toUpperCase()
export const bicGueltig = (v) => /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bicText(v))
