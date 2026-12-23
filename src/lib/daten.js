import { supabase, q, rpc } from '../supabase'

/* Gemeinsame Abfragen, die mehrere Seiten brauchen */

export const ladeFirma = () => q(supabase.from('firma').select('*').maybeSingle())

export function sucheKunden(term, max = 15, felder = '*') {
  let s = supabase.from('kunde').select(felder).eq('aktiv', true).order('anzeigename').limit(max)
  if (term) {
    const t = term.replace(/[%,()]/g, ' ').trim()
    s = s.or(`anzeigename.ilike.%${t}%,kundennr.ilike.%${t}%,telefon.ilike.%${t}%,mobil.ilike.%${t}%,ort.ilike.%${t}%`)
  }
  return q(s)
}

export function sucheArtikel(term) {
  let s = supabase.from('artikel').select('*').eq('aktiv', true).order('bezeichnung').limit(20)
  if (term) {
    const t = term.replace(/[%,()]/g, ' ').trim()
    s = s.or(`bezeichnung.ilike.%${t}%,artikelnr.ilike.%${t}%,herstellernr.ilike.%${t}%,ean.ilike.%${t}%,reifen_dimension.ilike.%${t}%`)
  }
  return q(s)
}

export async function sucheFahrzeuge(term) {
  let s = supabase.from('fahrzeug').select('*, kunde(*)').eq('aktiv', true).limit(15)
  if (term) {
    const t = term.replace(/[%,()\s-]/g, '').trim()
    s = s.or(`kennzeichen.ilike.%${term.trim()}%,fin.ilike.%${t}%`)
  }
  return q(s)
}

export const fahrzeugText = (f) =>
  f ? [f.kennzeichen, [f.marke, f.modell].filter(Boolean).join(' ')].filter(Boolean).join(' · ') : ''

export const kundeText = (k) => (k ? `${k.anzeigename} (${k.kundennr})` : '')

export const artikelText = (a) =>
  `${a.bezeichnung} · ${a.artikelnr}${a.herstellernr ? ' · ' + a.herstellernr : ''}`

export const vkPreis = (artikelId, kundeId) => rpc('vk_preis', { p_artikel: artikelId, p_kunde: kundeId })

export const KATEGORIEN = [
  { value: 'teil', label: 'Teil' },
  { value: 'oel', label: 'Öl' },
  { value: 'reifen', label: 'Reifen' },
  { value: 'arbeit', label: 'Arbeit' },
  { value: 'fremdleistung', label: 'Fremdleistung' },
  { value: 'gebuehr', label: 'Gebühr (HU, Entsorgung …)' },
  { value: 'sonstiges', label: 'Sonstiges' },
]
export const katLabel = (k) => KATEGORIEN.find((x) => x.value === k)?.label || k

export const AUFTRAG_STATUS = {
  angenommen: { label: 'Angenommen', color: 'blau' },
  in_arbeit: { label: 'In Arbeit', color: 'orange' },
  fertig: { label: 'Fertig', color: 'gelb' },
  abgerechnet: { label: 'Abgerechnet', color: 'gruen' },
  storniert: { label: 'Storniert', color: 'grau' },
}
