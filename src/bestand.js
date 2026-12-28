import { supabase, q } from './supabase'

/** Buchbestand jetzt. Die Übersicht führt nur aktive Artikel, bei den anderen zählen die Bewegungen */
export async function bestandJetzt(id) {
  const [b] = await q(supabase.from('v_lagerbestand').select('bestand').eq('id', id))
  if (b) return Number(b.bestand)
  return (await q(supabase.from('lagerbewegung').select('id, menge').eq('artikel_id', id).order('id'))).reduce((s, x) => s + Number(x.menge), 0)
}
