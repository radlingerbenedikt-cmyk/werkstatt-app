import { useNavigate } from 'react-router-dom'
import { supabase, q } from './supabase'
import { Kennzeichen, useLoad } from './ui'
import { freiesFach, imFach, schluesselbrett } from './lib/schluessel'

/** Abgerechnet heißt noch nicht abgeholt: Solange keine Übergabe eingetragen ist, zählt der Schlüssel zwei Wochen lang weiter */
export async function schluesselLaden() {
  const felder = 'id, auftragsnr, status, schluessel_fach, fahrzeug(kennzeichen, marke, modell), kunde(anzeigename)'
  const [offen, fertig] = await Promise.all([
    q(supabase.from('auftrag').select(felder).in('status', ['angenommen', 'in_arbeit', 'fertig']).not('schluessel_fach', 'is', null).limit(1000)),
    q(supabase.from('auftrag').select(felder).eq('status', 'abgerechnet').not('schluessel_fach', 'is', null).gte('fertig_am', new Date(Date.now() - 14 * 86400000).toISOString()).limit(300)),
  ])
  const alle = [...offen, ...fertig]
  const weg = new Set(alle.length ? (await q(supabase.from('fahrzeuguebergabe').select('auftrag_id').in('auftrag_id', alle.map((a) => a.id)))).map((u) => u.auftrag_id) : [])
  return alle.filter((a) => !weg.has(a.id))
}

/** Hinweis unter dem Feld: Fach schon belegt, sonst ein freies vorschlagen. Lädt das nicht, bleibt das Feld normal nutzbar */
export function FachHinweis({ fach, auftragId, onWahl }) {
  const state = useLoad(() => schluesselLaden().catch(() => null), [auftragId])
  if (!state.data) return null
  const da = imFach(state.data, fach, auftragId), frei = freiesFach(state.data)
  if (da.length) return <div className="hw gelb" role="status" style={{ gridColumn: '1 / -1' }}>Dort liegt schon der Schlüssel von {da.map((a) => a.fahrzeug?.kennzeichen || a.auftragsnr).join(', ')}. <button type="button" className="link" onClick={() => onWahl(frei)}>Fach {frei} nehmen</button></div>
  return String(fach || '').trim() ? null : <div style={{ gridColumn: '1 / -1' }}><button type="button" className="link" onClick={() => onWahl(frei)}>Fach {frei} ist frei: nehmen</button></div>
}

export function Schluesselbrett() {
  const nav = useNavigate()
  const state = useLoad(() => schluesselLaden().catch(() => null))
  const l = schluesselbrett(state.data || [])
  if (!l.length) return null
  return (
    <details className="card aufklapp schluesselbrett"><summary>Schlüssel ({l.length})</summary>
      <ul>{l.map((a) => <li key={a.id}><button type="button" onClick={() => nav(`/auftraege/${a.id}`)}>
        <b>{a.schluessel_fach}</b><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} />
        <span className="muted">{a.doppelt ? 'Fach doppelt belegt' : a.status === 'abgerechnet' ? 'abgerechnet, Übergabe nicht eingetragen' : a.kunde?.anzeigename}</span></button></li>)}</ul>
    </details>
  )
}
