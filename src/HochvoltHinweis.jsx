import { supabase, q } from './supabase'
import { useLoad } from './ui'
import { berechtigt, HOCHVOLT, istHochvolt } from './lib/pflichten'
import { isoDatum } from './lib/format'

/** Auftrag an einem Elektro- oder Hybridauto: Wer hat einen gültigen Hochvolt-Nachweis? Erst sichtbar, wenn der Betrieb Nachweise pflegt */
export default function HochvoltHinweis({ kraftstoff }) {
  const an = istHochvolt(kraftstoff)
  const state = useLoad(async () => {
    if (!an) return null
    const [nachweise, leute] = await Promise.all([q(supabase.from('mitarbeiter_nachweis').select('mitarbeiter_id, art, erworben, gueltig_bis, storniert').eq('storniert', false)), q(supabase.from('werkstatt_mitarbeiter').select('id, name').eq('aktiv', true).order('sort'))]).catch(() => [[], []])
    return nachweise.length ? berechtigt(nachweise, HOCHVOLT, leute, isoDatum()) : null
  }, [an])
  if (!an || !state.data) return null
  return <p className={state.data.length ? 'muted' : 'hinweis'} style={{ margin: '8px 0 0' }}>{state.data.length ? `Hochvolt: gültigen Nachweis haben ${state.data.join(', ')}.` : 'Hochvolt: Niemand hat einen gültigen Nachweis eingetragen. Das geht unter Nachweise → Mitarbeiter.'}</p>
}
