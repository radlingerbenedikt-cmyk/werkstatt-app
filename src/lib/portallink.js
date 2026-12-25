import { supabase, q } from '../supabase'
import { portalAktiv } from './kundenlink'
import { portalLink } from './kundentexte'

/**
 * Portal-Link genau dieses Kunden, unmittelbar vor dem Verschicken frisch gelesen. Hat er keinen gültigen,
 * entsteht ein neuer. Nie einen Link aus einer schon geladenen Seite verschicken: Er kann veraltet sein.
 */
export async function portalLinkFuer(kundeId) {
  if (!kundeId) throw new Error('Kein Kunde ausgewählt, deshalb gibt es keinen Portal-Link.')
  const lesen = () => q(supabase.from('kunde').select('id, portal_token, portal_bis').eq('id', kundeId).single())
  let k = await lesen()
  if (!portalAktiv(k)) {
    await q(supabase.from('kunde').update({ portal_token: crypto.randomUUID() }).eq('id', kundeId))
    k = await lesen()
  }
  if (k.id !== kundeId || !portalAktiv(k)) throw new Error('Für diesen Kunden konnte kein Portal-Link erstellt werden. Es wurde nichts verschickt.')
  return portalLink(k.portal_token)
}
