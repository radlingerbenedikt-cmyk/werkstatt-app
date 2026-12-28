/**
 * Prüfungen für Stammdaten. Jede gibt '' zurück, wenn alles passt oder nichts eingetragen ist, sonst den Satz fürs Feld.
 * In der Datenbank prüft Migration 114 die Zahlen und die Bankverbindung noch einmal.
 */
import { bicGueltig } from './eingabe.js'
import { ibanGueltig } from './portalzahlung.js'
import { zahlLesen } from './zahl.js'

const t = (v) => String(v ?? '').trim()
const eng = (v) => t(v).replace(/\s/g, '').toUpperCase()

export const emailFehler = (v) => (!t(v) || /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@.,;<>]{2,}$/.test(t(v)) ? '' : 'Das ist keine vollständige E-Mail-Adresse, z. B. name@firma.de')
export { plzFehler } from './land.js'
/** Lieferanten haben kein eigenes Feld fürs Land: auch ausländische Postleitzahlen durchlassen */
export const plzWeit = (v) => (!t(v) || /^(?=.*\d)[A-Z\d][A-Z\d -]{2,8}[A-Z\d]$/i.test(t(v)) ? '' : 'Das ist keine Postleitzahl')
export const telefonFehler = (v) => (!t(v) || (/^\+?[\d\s()/.-]+$/.test(t(v)) && t(v).replace(/\D/g, '').length >= 4) ? '' : 'Bitte nur Ziffern, +, /, - und Leerzeichen')
export function ustIdFehler(v) {
  const s = eng(v)
  if (!s) return ''
  if (/^DE/.test(s) || /^\d/.test(s)) return /^DE\d{9}$/.test(s) ? '' : 'Die USt-IdNr. besteht aus DE und neun Ziffern'
  return /^[A-Z]{2}[A-Z0-9]{2,12}$/.test(s) ? '' : 'Die USt-IdNr. beginnt mit dem Land, z. B. DE123456789'
}
export const ibanFehler = (v) => (!t(v) || ibanGueltig(v) ? '' : 'Diese IBAN stimmt nicht. Bitte noch einmal vergleichen')
export const bicFehler = (v) => (!t(v) || bicGueltig(v) ? '' : 'Der BIC hat 8 oder 11 Zeichen, z. B. COBADEFFXXX')

/** Ausländische, Behörden- und rote Kennzeichen sehen anders aus: abgelehnt wird nur, was kein Kennzeichen sein kann */
export const kennzeichenFehler = (v) => (!t(v) || (/^[\p{L}\d][\p{L}\d\s.·-]{1,14}$/u.test(t(v)) && /\d/.test(t(v))) ? '' : 'Das ist kein Kennzeichen, z. B. RO-AB 123')
export const kennzeichenUeblich = (v) => /^[A-ZÄÖÜ]{1,3}[-\s]*[A-Z]{1,2}[-\s]*[1-9]\d{0,3}[EH]?$/.test(t(v).toUpperCase())

/** EAN-8, UPC-12 und EAN-13 haben am Ende eine Prüfziffer. Andere Längen sind eigene Codes und bleiben erlaubt */
export function eanFehler(v) {
  const s = eng(v)
  if (!/^(\d{8}|\d{12}|\d{13})$/.test(s)) return ''
  const n = [...s.slice(0, -1)].reverse().reduce((x, z, i) => x + Number(z) * (i % 2 ? 1 : 3), 0)
  return (10 - (n % 10)) % 10 === Number(s.at(-1)) ? '' : 'Die Prüfziffer passt nicht. Bitte die Nummer noch einmal scannen'
}
/** Herstellwoche und Jahr am Ende der DOT-Nummer: „2423“ oder „DOT … 2423“ */
export function dotFehler(v, heute = new Date()) {
  const s = eng(v)
  if (!s) return ''
  const m = /(\d{2})(\d{2})$/.exec(s), jahr = heute.getFullYear() % 100
  return m && +m[1] >= 1 && +m[1] <= 53 && (+m[2] <= jahr || +m[2] >= 90) ? '' : 'Die letzten vier Ziffern sind Woche und Jahr, z. B. 2423'
}
/** Zahl in Grenzen, als Prüfung fürs Feld */
export const zwischen = (von, bis) => (v) => {
  let n
  try { n = zahlLesen(v) } catch (e) { return e.message }
  return n == null || (n >= von && n <= bis) ? '' : `Bitte eine Zahl von ${String(von).replace('.', ',')} bis ${bis.toLocaleString('de-DE')}`
}
/** Kilometer: leer ist erlaubt, Buchstaben und Minus nicht */
export function kmFehler(v) {
  const s = t(v).replace(/km$/i, '').replace(/[.\s]/g, '')
  return !s || (/^\d{1,7}$/.test(s) && Number(s) <= 3000000) ? '' : 'Bitte den km-Stand als ganze Zahl eingeben'
}

/**
 * Vor dem Speichern. liste: [Name, neuer Wert, Prüfung, alter Wert?]. Alte Fehler halten das Speichern nicht auf, sonst
 * ließe sich ein übernommener Kunde nicht mehr ändern. Die Felder zeigen ihre Meldung selbst (In mit „pruefe“).
 */
export function pruefen(liste) {
  const falsch = liste.filter(([, neu, , alt]) => alt === undefined || t(neu) !== t(alt)).map(([name, neu, fn]) => [name, fn(neu)]).filter(([, f]) => f)
  if (!falsch.length) return
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('felder-pruefen'))
  throw new Error(falsch.map(([name, f]) => `${name}: ${f}`).join('. ') + '.')
}

/** Mehr als 2000 km am Tag schafft niemand: meist eine Ziffer zu viel. Unter einem Tag zählt ein ganzer */
export function kmAuffaellig(vorher, nachher, seit, jetzt = new Date()) {
  const km = nachher - vorher, tage = Math.max(1, Math.ceil((jetzt - new Date(seit)) / 86400000))
  return km > 2000 * tage ? `${km.toLocaleString('de-DE')} km in ${tage === 1 ? 'höchstens einem Tag' : `${tage} Tagen`}` : ''
}
