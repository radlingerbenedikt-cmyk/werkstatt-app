import { supabase, q } from './supabase'
import { faellig } from './lib/pflichten'
import { isoDatum } from './lib/format'

/** Zahl der fälligen Prüfungen, Unterweisungen und Nachweise für „Heute zu tun“ */
export const pflichtenLaden = async () => {
  const [geraete, unterweisungen, nachweise, leute] = await Promise.all([
    q(supabase.from('geraet').select('id, naechste, gesperrt, aktiv').eq('aktiv', true)),
    q(supabase.from('unterweisung').select('thema, datum, naechste, storniert').eq('storniert', false)),
    q(supabase.from('mitarbeiter_nachweis').select('mitarbeiter_id, art, erworben, gueltig_bis, storniert').eq('storniert', false)),
    q(supabase.from('werkstatt_mitarbeiter').select('id').eq('aktiv', true)),
  ])
  const da = new Set(leute.map((m) => m.id))
  return faellig({ geraete, unterweisungen, nachweise: nachweise.filter((n) => da.has(n.mitarbeiter_id)) }, isoDatum())
}
