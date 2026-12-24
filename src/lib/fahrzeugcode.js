import { fahrzeugBereich } from './etiketten.js'

/** Fahrzeug zum QR-Aufkleber. Nach einem Halterwechsel klebt noch der alte: dann der heutige Eintrag mit derselben FIN. */
export async function fahrzeugZuCode(supabase, q, code) {
  const b = fahrzeugBereich(String(code || '').trim().replace(/ß/g, '-'))
  if (!b) return null
  const felder = 'id, kunde_id, kennzeichen, fin, aktiv'
  const l = await q(supabase.from('fahrzeug').select(felder).gte('id', b[0]).lte('id', b[1]).limit(2))
  if (l.length !== 1) throw new Error('Zu diesem Aufkleber gibt es kein Auto. Bitte über das Kennzeichen suchen.')
  if (l[0].aktiv !== false || !l[0].fin) return l[0]
  const neu = await q(supabase.from('fahrzeug').select(felder).eq('fin', l[0].fin).eq('aktiv', true).limit(2))
  return neu.length === 1 ? neu[0] : l[0]
}
/** Offener Auftrag zu diesem Auto, wenn es genau einen gibt */
export const offenerAuftrag = (autos, id) => { const l = autos.filter((a) => a.fahrzeug_id === id); return l.length === 1 ? l[0] : l.find((a) => a.status === 'in_arbeit') || null }
