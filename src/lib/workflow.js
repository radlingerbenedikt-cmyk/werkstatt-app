import {isoDatum} from './format.js'
import {wartungsstatus} from './wartungsintervall.js'
export const WORKFLOW={vorbereitung:'Auftragsvorbereitung',material:'Fehlteile',angebot:'Angebote',termin:'Terminerinnerung',abholung:'Abholnachricht',zahlung:'Zahlungserinnerung',service:'HU / Wartung',nachlauf:'Auftragsnachverfolgung'}
export function workflowPlan({auftraege,material,aufgaben,posten,fahrzeuge,wartung,stand}){
 const now=new Date(stand), heute=isoDatum(now), items=[], unknown=[]
 const add=(art,id,titel,text,ziel,prioritaet=2)=>items.push({id:`${art}:${id}`,art,titel,text,ziel,prioritaet})
 const rows=(v,k)=>{if(!Array.isArray(v)){unknown.push(k);return []}return v}
 for(const a of rows(auftraege,'Aufträge')){
  const titel=a.fahrzeug?.kennzeichen||a.auftragsnr||a.id, ziel=`/halle/${a.id}`
  if(a.status==='angenommen'){
   const fehlt=[!a.termin&&'Termin',!a.kundenwunsch?.trim()&&'Kundenwunsch',!(Number(a.dauer_min)>0)&&'Planzeit'].filter(Boolean)
   if(fehlt.length)add('vorbereitung',a.id,titel,`Prüfen: ${fehlt.join(', ')}`,ziel)
   const t=Date.parse(a.termin);if(t>=+now&&t-+now<=48*3600000)add('termin',a.id,titel,'Termin innerhalb von 48 Stunden – Erinnerung prüfen',ziel)
  }
  if(a.status==='fertig'&&!a.benachrichtigt_am)add('abholung',a.id,titel,'Keine Abholnachricht dokumentiert',ziel)
 }
 for(const m of rows(material,'Material'))add('material',m.artikel.id,m.artikel.bezeichnung,m.fehlt==null?'Bestand unbekannt':`Rechnerischer Fehlbestand: ${m.fehlt}`, '/bestellungen',1)
 for(const a of rows(aufgaben,'Aufgaben'))if(a.art!=='nachricht')add('nachlauf',a.id,a.titel,a.text,`/halle/${a.auftrag_id}`,a.prioritaet)
 for(const p of rows(posten,'Offene Posten'))if(Number(p.offen)>0&&p.zahlungsziel&&p.zahlungsziel<heute)add('zahlung',p.id,p.rechnungsnr||p.id,'Zahlungsziel überschritten – Zahlungseingang prüfen','/mahnwesen',1)
 const autos=rows(fahrzeuge,'Fahrzeuge'), byId=new Map(autos.map(a=>[a.id,a]));
 for(const a of autos)if(a.naechste_hu&&Date.parse(a.naechste_hu)-Date.parse(heute)<=30*86400000)add('service',`hu:${a.id}`,a.kennzeichen||a.id,`HU-Datum ${a.naechste_hu} prüfen`,`/kunden/${a.kunde_id}`)
 const latest=new Map();for(const r of rows(wartung,'Wartungsziele')){const k=JSON.stringify([r.fahrzeug_id,r.arbeit.trim().toLowerCase()]);if(!latest.has(k))latest.set(k,r)}
 for(const r of latest.values()){const a=byId.get(r.fahrzeug_id);if(!a)continue;const s=wartungsstatus(r,heute,a.km_stand,a.km_datum);if(['Fällig','Bald fällig','Kilometerstand fehlt'].includes(s))add('service',r.id,a.kennzeichen||a.id,`${r.arbeit}: ${s} (letzter Datenstand)`,`/kunden/${a.kunde_id}`)}
 unknown.push('Angebote: keine strukturierte Angebotsquelle angebunden')
 return {items:items.sort((a,b)=>a.prioritaet-b.prioritaet||a.id.localeCompare(b.id)),unknown}
}
export function workflowFilter(items,arten){return items.filter(a=>arten.includes(a.art))}
