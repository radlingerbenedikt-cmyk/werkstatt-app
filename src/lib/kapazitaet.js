import { plusTage, wochentag } from './kalender.js'
import { isoDatum } from './format.js'
export const montag = d => isoDatum(plusTage(d,-((wochentag(d)+6)%7)))
const tage=['mo','di','mi','do','fr','sa','so']
export function kapazitaet(daten,firma){
 const liste=daten.map((d,i)=>{
  const h=firma?.['arbeitszeit_'+tage[i]], soll=d.geschlossen?0:h==null||h===''?null:Number(h)*60
  const plan=Number(d.plan_minuten), ist=Number(d.zahlen.ist_minuten), verkauft=Number(d.zahlen.verkaufte_minuten)
  return {...d,soll,plan,ist,verkauft,frei:soll===null?null:Math.max(0,soll-plan),engpass:soll!==null&&plan>soll}
 })
 const sum=k=>liste.reduce((s,d)=>s+d[k],0), komplett=liste.length===7&&liste.every(d=>d.soll!==null)
 const soll=komplett?sum('soll'):null
 return {liste,soll,plan:sum('plan'),ist:sum('ist'),verkauft:sum('verkauft'),frei:komplett?sum('frei'):null,auslastung:soll>0?sum('plan')/soll*100:null,produktivitaet:sum('ist')>0?sum('verkauft')/sum('ist')*100:null}
}
