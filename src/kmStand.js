import { supabase, q } from './supabase'
import { isoDatum } from './lib/format'
import { kmUebernehmen } from './lib/nurwenn'

/** km-Stand aus einem Auftrag ans Fahrzeug weitergeben. Frisch gelesen, denn die Seite kann lange offen sein */
export async function kmAnsFahrzeug(id, km, berichtigt) {
  const [f] = await q(supabase.from('fahrzeug').select('km_stand').eq('id', id))
  if (f && kmUebernehmen(f.km_stand, km, berichtigt)) await q(supabase.from('fahrzeug').update({ km_stand: km, km_datum: isoDatum() }).eq('id', id))
}
