import { supabase, q, rpc } from './supabase'
import { falls } from './lib/ladefehler'
import { faellig } from './lib/pflichten'
import { isoDatum } from './lib/format'

/** Alle gültigen Nachweise ohne Nummer und Notiz. Die sehen seit Migration 119 nur der Mitarbeiter selbst und wer Einstellungen ändern darf */
export const nachweiseLaden = async () => await falls(rpc('nachweise_liste'), null) ?? q(supabase.from('mitarbeiter_nachweis').select('mitarbeiter_id, art, erworben, gueltig_bis, storniert').eq('storniert', false))

/** Zahl der fälligen Prüfungen, Unterweisungen und Nachweise für „Heute zu tun“ */
export const pflichtenLaden = async () => {
  const [geraete, unterweisungen, nachweise, leute] = await Promise.all([
    q(supabase.from('geraet').select('id, naechste, gesperrt, aktiv').eq('aktiv', true)),
    q(supabase.from('unterweisung').select('thema, datum, naechste, storniert').eq('storniert', false)),
    nachweiseLaden(),
    q(supabase.from('werkstatt_mitarbeiter').select('id').eq('aktiv', true)),
  ])
  const da = new Set(leute.map((m) => m.id))
  return faellig({ geraete, unterweisungen, nachweise: nachweise.filter((n) => da.has(n.mitarbeiter_id)) }, isoDatum())
}
