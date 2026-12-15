import {dienstleistung} from './dienstleistung.js'
// Aggregate whole orders; never count the same recorded time twice.
export function leistungswert(rows){
 const orders=new Map(), seen=new Set(), groups=new Map(); let ausgeschlossen=0
 const valid=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))
 for(const r of rows){
  if(!r.rechnung_id||!valid(r.erloes_netto)){ausgeschlossen++;continue}
  if(seen.has(r.rechnung_id))continue;seen.add(r.rechnung_id)
  const id=r.auftrag_id?'a:'+r.auftrag_id:'r:'+r.rechnung_id
  const o=orders.get(id)||{id,gruppe:dienstleistung(r.kundenwunsch),umsatz:0,material:0,roh:0,ek:true,zeit:r.auftrag_id&&valid(r.ist_minuten)&&Number(r.ist_minuten)>0?Number(r.ist_minuten):null,n:0}
  if(o.gruppe!==dienstleistung(r.kundenwunsch))o.gruppe='Gemischt'
  if(!valid(r.ist_minuten)||Number(r.ist_minuten)!==o.zeit)o.zeit=null
  o.n++;o.umsatz+=Math.round(Number(r.erloes_netto)*100)
  if(!valid(r.positionen_ohne_ek)||Number(r.positionen_ohne_ek)!==0||!valid(r.material_ek)||!valid(r.rohertrag))o.ek=false
  else{o.material+=Math.round(Number(r.material_ek)*100);o.roh+=Math.round(Number(r.rohertrag)*100)}
  orders.set(id,o)
 }
 for(const o of orders.values()){
  const g=groups.get(o.gruppe)||{name:o.gruppe,n:0,belege:0,umsatz:0,material:0,roh:0,ek:true,zeit:0,vergleichRoh:0,vergleichN:0}
  g.n++;g.belege+=o.n;g.umsatz+=o.umsatz;g.ek&&=o.ek;g.material+=o.material;g.roh+=o.roh
  if(o.ek&&o.zeit!==null){g.zeit+=o.zeit;g.vergleichRoh+=o.roh;g.vergleichN++}
  groups.set(o.gruppe,g)
 }
 return {ausgeschlossen,liste:[...groups.values()].map(g=>({...g,umsatz:g.umsatz/100,material:g.ek?g.material/100:null,rohertrag:g.ek?g.roh/100:null,stundenertrag:g.zeit?g.vergleichRoh/100*60/g.zeit:null}))}
}
