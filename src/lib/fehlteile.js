// Unverbindlicher Materialbedarf: keine Reservierung, keine Lagerbuchung.
export function fehlteile(auftraege, positionen, artikel, bestand) {
 const offen = new Set(auftraege.filter(a=>['angenommen','in_arbeit'].includes(a.status)).map(a=>a.id))
 const stammdaten = new Map(artikel.map(a=>[a.id,a]))
 const lager = new Map(bestand.map(a=>[a.id,Math.round(Number(a.bestand)*1000)]))
 const bedarf = new Map()
 for(const p of positionen){
  const a=stammdaten.get(p.artikel_id), menge=Math.round(Number(p.menge)*1000)
  if(!offen.has(p.auftrag_id)||!a?.bestandsgefuehrt||!Number.isFinite(menge)||menge<=0) continue
  const b=bedarf.get(a.id)||{artikel:a,menge:0,auftraege:new Set()}
  b.menge+=menge; b.auftraege.add(p.auftrag_id); bedarf.set(a.id,b)
 }
 return [...bedarf.values()].map(b=>{
  const vorhanden=lager.get(b.artikel.id), bekannt=b.artikel.aktiv&&Number.isFinite(vorhanden)
  return {...b,menge:b.menge/1000,auftraege:[...b.auftraege],bestand:bekannt?vorhanden/1000:null,fehlt:bekannt?Math.max(0,b.menge-vorhanden)/1000:null}
 }).filter(b=>b.fehlt===null||b.fehlt>0).sort((a,b)=>a.artikel.bezeichnung.localeCompare(b.artikel.bezeichnung,'de'))
}
