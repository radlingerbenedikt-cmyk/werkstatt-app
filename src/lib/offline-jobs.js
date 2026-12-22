import { supabase, q, rpc } from '../supabase'
import { registriere } from './offline'
import { speichereCheckin } from './checkin'

/* Was in der Halle auch ohne Netz geht */
registriere('foto', async (d) => {
  const da = await q(supabase.from('auftrag_foto').select('id').eq('id', d.id))
  if (!da.length) await q(supabase.from('auftrag_foto').insert(d))
})
registriere('notiz', async ({ auftrag_id, zeile }) => {
  const a = await q(supabase.from('auftrag').select('interne_notiz').eq('id', auftrag_id).single())
  if ((a.interne_notiz || '').includes(zeile)) return
  await q(supabase.from('auftrag').update({ interne_notiz: [a.interne_notiz, zeile].filter(Boolean).join('\n') }).eq('id', auftrag_id))
})
registriere('status', async ({ auftrag_id, status, zeit }) => {
  const a = await q(supabase.from('auftrag').select('status, fertig_am').eq('id', auftrag_id).single())
  if (['abgerechnet', 'storniert'].includes(a.status)) return
  await q(supabase.from('auftrag').update({ status, ...(status === 'fertig' && !a.fertig_am ? { fertig_am: zeit } : {}) }).eq('id', auftrag_id))
})
registriere('durchsicht', async ({ auftrag_id, punkte, angebote, fotos = [] }) => {
  const da = new Set(fotos.length ? (await q(supabase.from('auftrag_foto').select('id').in('id', fotos.map((f) => f.id)))).map((f) => f.id) : [])
  for (const f of fotos) if (!da.has(f.id)) await q(supabase.from('auftrag_foto').insert({ ...f, auftrag_id }))
  return rpc('check_speichern', { p_auftrag: auftrag_id, p_art: 'werkstatt', p_punkte: punkte, p_angebote: angebote })
})
registriere('checkin', (p) => speichereCheckin(p))
registriere('zeit_start', ({ auftrag_id, zeit }) => rpc('zeit_start', { p_auftrag: auftrag_id, p_zeit: zeit }))
registriere('zeit_stopp', ({ auftrag_id, zeit }) => rpc('zeit_stopp', { p_auftrag: auftrag_id, p_zeit: zeit }))
