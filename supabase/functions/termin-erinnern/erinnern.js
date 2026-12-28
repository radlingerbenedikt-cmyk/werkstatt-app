// Terminerinnerung am Vortag – Logik ohne Deno, damit testbar
import { pruefe } from '../mail-senden/versand.js'
import { terminText } from './text.js'

/** Alle fälligen Erinnerungen verschicken. Eine, die nicht geht, hält die anderen nicht auf */
export async function erinnernAlle({ db, senden, cfg }) {
  const { data, error } = await db.rpc('termine_erinnern_holen', { p_max: 30 })
  if (error) throw new Error(error.message)
  let ok = 0, fehler = 0
  for (const z of data?.termine || []) {
    const { betreff, text } = terminText(z, data.firma)
    let grund = null
    try { await senden(pruefe({ an: z.email, betreff, text, antwortAn: data.firma?.email }, cfg)) } catch (e) { grund = String(e?.message || e) }
    const melden = () => db.rpc('termin_erinnert_melden', { p_auftrag: z.auftrag, p_termin: z.termin, p_empfaenger: z.email, p_betreff: betreff, p_text: text, p_fehler: grund })
    let r = await melden()
    if (r.error) r = await melden()
    if (r.error && !grund) { console.error('termin_erinnert_melden', r.error.code || ''); throw new Error('Versand angehalten: Der Vermerk ließ sich nicht speichern.') }   // sonst ginge die E-Mail beim nächsten Lauf noch einmal raus
    if (grund) fehler++; else ok++
  }
  return { an: data?.an === true, gesendet: ok, fehler }
}
