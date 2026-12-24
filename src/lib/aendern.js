// Formulare speichern nur, was wirklich geändert wurde. So überschreiben sich zwei Leute am selben Datensatz nicht gegenseitig (reine Logik, testbar).
import { datum } from './format.js'

const norm = (v) => v === undefined || v === null || v === '' || Number.isNaN(v) ? null : typeof v === 'object' ? JSON.stringify(v) : String(v)
const gleich = (a, b) => norm(a) === norm(b)

/**
 * Nur die Felder, die sich gegenüber dem geöffneten Stand geändert haben.
 * Kennt der geöffnete Stand ein Feld gar nicht, konnte es niemand sehen: Leer heißt dann nicht „löschen“.
 */
export const aenderungen = (alt, neu) => Object.fromEntries(Object.entries(neu).filter(([k, v]) => (alt && k in alt ? !gleich(alt[k], v) : norm(v) !== null)))

/** Felder, die inzwischen jemand anderes geändert hat, und zwar anders als hier: [{ feld, dort, hier }] */
export const konflikte = (alt, geaendert, jetzt) => Object.keys(geaendert)
  .filter((k) => alt && k in alt && !gleich(alt[k], jetzt[k]) && !gleich(geaendert[k], jetzt[k]))
  .map((k) => ({ feld: k, dort: jetzt[k], hier: geaendert[k] }))

const NAME = { plz: 'PLZ', fin: 'Fahrgestellnummer', hsn: 'HSN', tsn: 'TSN', iban: 'IBAN', bic: 'BIC', email: 'E-Mail', ust_id: 'USt-IdNr.', km_stand: 'km-Stand', naechste_hu: 'nächste HU', strasse: 'Straße', ek_netto: 'EK netto', vk_netto: 'VK netto',
  ust_satz: 'Steuersatz', ust_saetze: 'Steuersätze', standard_ust: 'Standard-USt', prioritaet: 'Priorität', zustaendig: 'Zuständig', faellig: 'Fällig', geschaeftsfuehrer: 'Geschäftsführer', oeffnungszeiten: 'Öffnungszeiten', erklaerung: 'Erklärung', interne_notiz: 'Interne Notiz' }
const name = (k) => NAME[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ')
const wert = (v) => {
  if (norm(v) === null) return 'leer'
  if (typeof v === 'boolean') return v ? 'ja' : 'nein'
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) return datum(v)
  const s = typeof v === 'number' ? String(v).replace('.', ',') : Array.isArray(v) ? v.join(', ') : norm(v)
  return `„${s.length > 80 ? `${s.slice(0, 80)} …` : s}“`
}
export const konfliktText = (liste) => `Inzwischen hat jemand anderes etwas geändert:\n\n${liste.map((k) => `${name(k.feld)}: dort ${wert(k.dort)}, bei dir ${wert(k.hier)}`).join('\n')}\n\nDeine Eingabe trotzdem speichern?`

/** Vertippte Zahl (NaN), auch in Listen und Unterfeldern: In der Datenbank käme „leer“ an und der alte Wert wäre still weg */
const vertippt = (v) => Number.isNaN(v) || (!!v && typeof v === 'object' && Object.values(v).some(vertippt))

/**
 * db = { lesen(), schreiben(werte) }, fragen(text) → true, wenn die eigene Eingabe gelten soll.
 * immer: Felder, die bei jeder Änderung mitgehen, etwa ein Zeitstempel. Ergebnis: gespeicherter Datensatz oder false (abgebrochen).
 */
export async function aendernMit(db, alt, neu, fragen, immer = {}) {
  const falsch = Object.keys(neu).filter((k) => vertippt(neu[k]))
  if (falsch.length) throw new Error(`${falsch.map(name).join(', ')}: Das ist keine Zahl. Es wurde nichts gespeichert.`)
  const geaendert = aenderungen(alt, neu)
  const jetzt = await db.lesen()
  if (!jetzt) throw new Error('Diesen Eintrag gibt es nicht mehr. Bitte die Seite neu laden.')
  if (!Object.keys(geaendert).length) return jetzt
  const streit = konflikte(alt, geaendert, jetzt)
  if (streit.length && !(await fragen(konfliktText(streit)))) return false
  return db.schreiben({ ...geaendert, ...immer })
}
