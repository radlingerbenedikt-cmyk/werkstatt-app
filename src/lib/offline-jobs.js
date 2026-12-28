import { supabase, q, rpc } from '../supabase'
import { registriere } from './offline'
import { speichereCheckin } from './checkin'
import { gibtEsNicht } from './ladefehler'

/* Was in der Halle auch ohne Netz geht */
registriere('foto', async (d) => {
  const da = await q(supabase.from('auftrag_foto').select('id').eq('id', d.id))
  if (!da.length) await q(supabase.from('auftrag_foto').insert(d))
})
registriere('notiz', ({ auftrag_id, zeile }) => rpc('auftrag_notiz', { p_auftrag: auftrag_id, p_zeile: zeile }))
registriere('status', async ({ auftrag_id, status, zeit, kontrolle }) => {
  const a = await q(supabase.from('auftrag').select('status, fertig_am').eq('id', auftrag_id).single())
  if (['abgerechnet', 'storniert'].includes(a.status) || (status === 'in_arbeit' && a.status === 'fertig')) return { schon: a.status }   // jemand war schneller
  // Schon einmal fertig gewesen: Zeitpunkt vom Handy an die Uhr geben, sonst zählt die Zeit bis zur Übertragung
  if (status === 'fertig' && a.fertig_am) await rpc('zeit_stopp', { p_auftrag: auftrag_id, p_zeit: zeit }).catch(() => {})   // meldet sonst der eigene Eintrag „Uhr gestoppt“
  await q(supabase.from('auftrag').update({ status, ...(status === 'fertig' && !a.fertig_am ? { fertig_am: zeit } : {}), ...(status === 'fertig' && kontrolle ? { endkontrolle: kontrolle } : {}) }).eq('id', auftrag_id))
})
registriere('durchsicht', async ({ auftrag_id, punkte, angebote, fotos = [] }) => {
  const da = new Set(fotos.length ? (await q(supabase.from('auftrag_foto').select('id').in('id', fotos.map((f) => f.id)))).map((f) => f.id) : [])
  for (const f of fotos) if (!da.has(f.id)) await q(supabase.from('auftrag_foto').insert({ ...f, auftrag_id }))
  return rpc('check_speichern', { p_auftrag: auftrag_id, p_art: 'werkstatt', p_punkte: punkte, p_angebote: angebote })
})
registriere('checkin', (p) => speichereCheckin(p))
registriere('scan', ({ id, auftrag_id, code }) => rpc('scan_buchen', { p_id: id, p_auftrag: auftrag_id, p_code: code }))
registriere('zeit_start', ({ auftrag_id, zeit, position_id, arbeit }) => {
  const einfach = () => rpc('zeit_start', { p_auftrag: auftrag_id, p_zeit: zeit })
  return arbeit ? rpc('zeit_start_arbeit', { p_auftrag: auftrag_id, p_zeit: zeit, p_position: position_id }).catch((e) => {
    // Ohne Migration 113, oder wenn die Arbeit inzwischen gelöscht ist: Die Zeit geht nie verloren, sie zählt für den ganzen Auftrag
    if (gibtEsNicht(e) || (position_id && /gehört nicht zu diesem Auftrag/.test(e?.message || ''))) return einfach()
    throw e
  }) : einfach()
})
registriere('arbeit', ({ was, zeit, pause }) => rpc('arbeit_stempeln', { p_was: was, p_zeit: zeit, p_pause: pause }))   // Kommen und Gehen, zweimal gesendet zählt einmal (117)
registriere('zeit_stopp', ({ auftrag_id, zeit }) => rpc('zeit_stopp', { p_auftrag: auftrag_id, p_zeit: zeit }))
