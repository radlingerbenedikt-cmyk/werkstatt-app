import { supabase, q, rpc } from '../supabase'
import { GROB, kennzeichenOder, kern, passt, sucheIn } from './suchtext'

/* Gemeinsame Abfragen, die mehrere Seiten brauchen */

export const ladeFirma = () => q(supabase.from('firma').select('*').maybeSingle())

/** Ohne auchAlte nur, wer noch Kunde ist: für jede Auswahl. auchAlte ist zum Nachschlagen, Stillgelegte stehen hinten. */
export async function sucheKunden(term, max = 15, felder = '*', { auchAlte = false } = {}) {
  let s = supabase.from('kunde').select(felder)
  s = auchAlte ? s.is('anonymisiert_am', null).order('aktiv', { ascending: false }) : s.eq('aktiv', true)
  s = s.order('anzeigename').limit(term ? Math.max(max, GROB) : max)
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
  return l.filter((f) => (auchAlte || f.kunde?.aktiv !== false) && [f.kennzeichen, f.fin].some((x) => kern(x).toLowerCase().includes(t))).slice(0, max)
}

/** Kunden, dazu Autos mit passendem Kennzeichen oder FIN. Autotreffer tragen _auto und stehen vorn, wenn die Eingabe eine Ziffer enthält */
export async function sucheKundenMitAuto(term) {
  const [kunden, autos] = await Promise.all([sucheKunden(term), kern(term).length > 1 ? sucheFahrzeuge(term, { max: 8 }) : []])
  const l = autos.filter((f) => f.kunde).map(({ kunde, ...f }) => ({ ...kunde, _auto: f, _key: f.id }))
  return /\d/.test(term) ? [...l, ...kunden] : [...kunden, ...l]
}
/** Kundenliste mit einem Suchfeld für alles. Über ein Auto gefundene Kunden sind immer dabei, auch stillgelegte */
export async function sucheKundenListe(term, max, { auchAlte } = {}) {
  const felder = '*, fahrzeug(id, kennzeichen, aktiv)'
  const [l, autos] = await Promise.all([sucheKunden(term, max, felder, { auchAlte }), kern(term).length > 1 ? sucheFahrzeuge(term, { felder: 'id, kennzeichen, fin, aktiv, kunde_id, kunde(anonymisiert_am)', auchAlte: true, max: 30 }) : []])
  const treffer = autos.filter((f) => f.kunde && !f.kunde.anonymisiert_am)
  const fehlen = [...new Set(treffer.map((f) => f.kunde_id))].filter((id) => !l.some((k) => k.id === id))
  const dazu = fehlen.length ? await q(supabase.from('kunde').select(felder).in('id', fehlen)) : []
  const mit = (k) => ({ ...k, treffer: treffer.filter((f) => f.kunde_id === k.id) })
  return (/\d/.test(term) ? [...dazu, ...l] : [...l, ...dazu]).map(mit)
}

/** Erinnerungen und Angebote ohne stillgelegte Autos und Kunden. Zeilen mit fahrzeug_id und kunde_id */
export async function nurAktive(zeilen) {
  if (!zeilen.length) return zeilen
  const [f, k] = await Promise.all(['fahrzeug', 'kunde'].map((t) => q(supabase.from(t).select('id').eq('aktiv', false)).then((l) => new Set(l.map((x) => x.id)))))
  return zeilen.filter((z) => !f.has(z.fahrzeug_id) && !k.has(z.kunde_id))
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
