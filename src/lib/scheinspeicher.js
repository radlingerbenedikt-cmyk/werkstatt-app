// Zusätzliche Angaben aus dem Fahrzeugschein. Fehlt die Tabelle in der Datenbank noch (Migration 101), läuft alles andere weiter.
import { NUR_SCHEIN } from './scheinfelder.js'

const ohneTabelle = (e) => ['PGRST205', '42P01'].includes(e?.code)
const pruefen = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message), { code: error.code }); return data }

/** → { da: Tabelle vorhanden, daten } */
export async function scheinLaden(supabase, id) {
  const r = await supabase.from('fahrzeugschein').select('id, daten').eq('id', id)
  if (ohneTabelle(r.error)) return { da: false, daten: {} }
  return { da: true, daten: pruefen(r)[0]?.daten || {} }
}
/** Nur geänderte Felder; was inzwischen ein anderes Gerät eingetragen hat, bleibt. neu: { Code: Wert }, '' löscht. → false, wenn die Tabelle fehlt */
export async function scheinSichern(supabase, id, neu) {
  const werte = Object.entries(neu).filter(([k]) => NUR_SCHEIN.includes(k))
  if (!werte.length) return true
  const alt = await supabase.from('fahrzeugschein').select('id, daten').eq('id', id)
  if (ohneTabelle(alt.error)) return false
  const da = pruefen(alt)[0], daten = { ...da?.daten }
  for (const [k, v] of werte) if (v) daten[k] = v; else delete daten[k]
  if (da) pruefen(await supabase.from('fahrzeugschein').update({ daten }).eq('id', id).select('id'))
  else pruefen(await supabase.from('fahrzeugschein').insert({ id, daten }).select('id'))
  return true
}
