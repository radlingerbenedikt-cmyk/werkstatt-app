import { supabase, q, rpc } from '../supabase'
import { GROB, kennzeichenOder, kern, passt, sucheIn } from './suchtext'

/* Gemeinsame Abfragen, die mehrere Seiten brauchen */

export const ladeFirma = () => q(supabase.from('firma').select('*').maybeSingle())

export async function sucheKunden(term, max = 15, felder = '*') {
  const s = supabase.from('kunde').select(felder).eq('aktiv', true).order('anzeigename').limit(term ? Math.max(max, GROB) : max)
  if (!term) return q(s)
  const l = await q(sucheIn(s, term, ['anzeigename', 'kundennr', 'ort', 'email'], { nummern: ['kundennr'], tel: ['telefon', 'mobil'] }))
  return l.filter((k) => passt(term, [k.anzeigename, k.kundennr, k.ort, k.email, k.telefon, k.mobil])).slice(0, max)
}

export async function sucheArtikel(term) {
  const s = supabase.from('artikel').select('*').eq('aktiv', true).order('bezeichnung').limit(term ? GROB : 20)
  if (!term) return q(s)
  const nummern = ['bezeichnung', 'artikelnr', 'herstellernr', 'reifen_dimension']
  const l = await q(sucheIn(s, term, [...nummern, 'ean'], { nummern }))
  return l.filter((a) => passt(term, [a.bezeichnung, a.artikelnr, a.herstellernr, a.ean, a.reifen_dimension])).slice(0, 20)
}

export async function sucheFahrzeuge(term, { felder = '*, kunde(*)', auchAlte = false, max = 15 } = {}) {
  let s = supabase.from('fahrzeug').select(felder).order('aktiv', { ascending: false }).order('kennzeichen').limit(term ? GROB : max)
  if (!auchAlte) s = s.eq('aktiv', true)
  if (!term) return q(s)
  if (!kern(term)) return []
  const t = kern(term).toLowerCase()
  const l = await q(s.or(kennzeichenOder(term)))
  return l.filter((f) => [f.kennzeichen, f.fin].some((x) => kern(x).toLowerCase().includes(t))).slice(0, max)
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
