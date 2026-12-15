// Rechnungsbasierte Kundenbindung, keine tatsächlichen Besuchs- oder Abwanderungsdaten.
export function kundenwert(rows, stichtag, inaktivTage=180) {
 const groups=new Map(), seen=new Set(), end=Date.parse(stichtag+'T00:00:00Z'); let ausgeschlossen=0
 for(const r of rows){
  if(!r.kunde_id || !r.rechnung_id || !/^\d{4}-\d{2}-\d{2}$/.test(r.rechnungsdatum||'') || !Number.isFinite(Date.parse(r.rechnungsdatum)) || r.rechnungsdatum>stichtag || r.erloes_netto==null || !Number.isFinite(Number(r.erloes_netto))){ausgeschlossen++;continue}
  if(seen.has(r.rechnung_id))continue; seen.add(r.rechnung_id)
  const g=groups.get(r.kunde_id)||{id:r.kunde_id,name:'Kunde',letzte:'',umsatz:0,roh:0,ekFehlt:false,n:0,auftraege:new Set()}
  if(r.rechnungsdatum>=g.letzte){g.letzte=r.rechnungsdatum;g.name=r.kunde||'Kunde'}
  g.n++;g.umsatz+=Math.round(Number(r.erloes_netto)*100)
  if(r.rohertrag==null||!Number.isFinite(Number(r.rohertrag))||r.positionen_ohne_ek==null||Number(r.positionen_ohne_ek)!==0)g.ekFehlt=true
  else g.roh+=Math.round(Number(r.rohertrag)*100)
  if(r.auftrag_id)g.auftraege.add(r.auftrag_id)
  groups.set(g.id,g)
 }
 const liste=[...groups.values()].map(({auftraege,roh,umsatz,...g})=>({...g,umsatz:umsatz/100,rohertrag:g.ekFehlt?null:roh/100,mittel:umsatz/100/g.n,auftraege:auftraege.size,inaktiv:(end-Date.parse(g.letzte))/86400000>=inaktivTage}))
 return {liste,ausgeschlossen,wiederkehr:liste.length?100*liste.filter(g=>g.auftraege>=2).length/liste.length:null,inaktiv:liste.filter(g=>g.inaktiv).length}
}
