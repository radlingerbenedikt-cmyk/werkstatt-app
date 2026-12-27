import { isoDatum } from './format.js'
import { gueltigeRechnung } from './ablauf.js'

/** Was mit einer Rechnung los ist: Beschriftung, Farbe und offener Betrag */
export function zahlstatus(r, storniert) {
  if (r.status === 'entwurf') return { label: 'Entwurf', color: 'gelb', key: 'entwurf' }
  if (r.typ === 'storno') return { label: 'Storno', color: 'rot', key: 'storno' }
  if (storniert) return { label: 'Storniert', color: 'grau', key: 'storniert' }
  const bezahlt = (r.zahlung || []).reduce((s, z) => s + Number(z.betrag), 0)
  const offen = Math.round((Number(r.summe_brutto) - bezahlt) * 100) / 100
  if (offen < 0) return { label: 'Bezahlt, Guthaben', color: 'gelb', key: 'bezahlt', offen: 0, zuviel: -offen }
  if (offen <= 0) return { label: 'Bezahlt', color: 'gruen', key: 'bezahlt', offen: 0 }
  if (r.zahlungsziel && r.zahlungsziel < isoDatum()) return { label: 'Überfällig', color: 'rot', key: 'ueberfaellig', offen }
  return { label: bezahlt > 0 ? 'Teilbezahlt' : 'Offen', color: 'blau', key: 'offen', offen }
}

/** Eine Nummer für den ganzen Vorgang: AU-2026-00012 → 2026-00012. Das Angebot heißt AN-2026-00012, der Auftrag behält seine Nummer. Rechnungen haben ihre eigene, das ist Vorschrift */
export const vorgangsnr = (a) => String(a?.auftragsnr || '').replace(/^\D+/, '')
export const angebotsnr = (a) => `AN-${vorgangsnr(a)}`
export const istAngebot = (a) => ['offen', 'verschickt'].includes(a?.angebot) && a.status === 'angenommen'

export const ANGEBOT_STATUS = { offen: { label: 'Zu schreiben', color: 'gelb' }, verschickt: { label: 'Wartet auf Antwort', color: 'blau' }, zugesagt: { label: 'Zugesagt', color: 'gruen' } }

/**
 * Ein Vorgang = Angebot, Auftrag und Rechnung zusammen. Rechnungen ohne Auftrag (Teileverkauf) sind ein eigener Vorgang.
 * → [{ key, datum, kunde, fahrzeug, auftrag, rechnung, zs, offen, ziel }], neueste zuerst. rechnungen null = kein Recht oder nicht geladen.
 */
export function vorgaenge(auftraege = [], rechnungen = null) {
  const alle = rechnungen || [], storniert = new Set(alle.map((r) => r.storno_von_id).filter(Boolean)), jeAuftrag = new Map()
  for (const r of alle) if (r.auftrag_id) jeAuftrag.set(r.auftrag_id, [...(jeAuftrag.get(r.auftrag_id) || []), r])
  const mit = (r) => ({ rechnung: r, zs: r ? zahlstatus(r, storniert.has(r.id)) : null })
  const zeilen = auftraege.map((a) => {
    const v = { key: 'a' + a.id, datum: a.annahme_am, kunde: a.kunde, fahrzeug: a.fahrzeug, auftrag: a, ...mit(gueltigeRechnung((jeAuftrag.get(a.id) || []).toSorted((x, y) => String(x.erstellt_am).localeCompare(String(y.erstellt_am))))) }
    const wartet = v.zs && v.zs.key !== 'bezahlt'
    return { ...v, offen: ['angenommen', 'in_arbeit', 'fertig'].includes(a.status) || !!wartet, ziel: v.rechnung ? `/rechnungen/${v.rechnung.id}` : `/auftraege/${a.id}` }
  })
  const da = new Set(auftraege.map((a) => a.id))
  for (const r of alle) {
    if (r.typ === 'storno' || da.has(r.auftrag_id)) continue   // Stornos stehen im Reiter Rechnungen
    const v = { key: 'r' + r.id, datum: r.erstellt_am, kunde: r.kunde, fahrzeug: r.fahrzeug, auftrag: null, ...mit(r) }
    zeilen.push({ ...v, offen: !['bezahlt', 'storniert'].includes(v.zs.key), ziel: `/rechnungen/${r.id}` })
  }
  return zeilen.sort((a, b) => String(b.datum).localeCompare(String(a.datum)))
}
