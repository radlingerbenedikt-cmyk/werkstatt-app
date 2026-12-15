import { dienstleistung } from './dienstleistung.js'
// Nur vollständige Gruppen erhalten eine Stundenrate; Auftragszeit nie doppelt zählen.
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100
export function rentabilitaet(rows, art = 'kunde') {
 const gruppen = new Map(), auftraege = new Map()
 for (const r of rows) if (r.auftrag_id) auftraege.set(r.auftrag_id, (auftraege.get(r.auftrag_id) || 0) + 1)
 for (const r of rows) {
  const id = art === 'dienstleistung' ? dienstleistung(r.kundenwunsch) : art === 'fahrzeug' ? r.fahrzeug_id : r.kunde_id
  if (!id) continue
  const g = gruppen.get(id) || { id, name: art === 'dienstleistung' ? id : art === 'fahrzeug' ? [r.kennzeichen,r.fahrzeug_modell].filter(Boolean).join(' · ') || 'Fahrzeug' : r.kunde || 'Kunde', n:0, umsatz:0, rohertrag:0, material:0, minuten:0, unvollstaendig:0 }
  g.material += Number(r.material_ek || 0); g.n++; g.umsatz += Number(r.erloes_netto); g.rohertrag += Number(r.rohertrag)
  if (!(Number(r.ist_minuten)>0) || r.positionen_ohne_ek == null || Number(r.positionen_ohne_ek)!==0 || !r.auftrag_id || auftraege.get(r.auftrag_id)!==1) g.unvollstaendig++
  else g.minuten += Number(r.ist_minuten)
  gruppen.set(id,g)
 }
 return [...gruppen.values()].map(g=>({...g,umsatz:r2(g.umsatz),rohertrag:r2(g.rohertrag),stundenertrag:!(art === 'dienstleistung' && ['Gemischt','Nicht zugeordnet'].includes(g.id)) && !g.unvollstaendig && g.minuten>=120?r2(g.rohertrag*60/g.minuten):null}))
}
