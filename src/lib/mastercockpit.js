import {empfehlungen} from './unternehmensberater.js'
const valid=x=>typeof x==='number'&&Number.isFinite(x)
export function masterCockpit(u={},r=null){
 const checks=[]; const add=(id,label,actual,target)=>checks.push({id,label,actual,target,ratio:valid(actual)&&valid(target)&&target>0?actual/target:null})
 add('deckung','Monatliche Kostendeckung',r?.roh,u.kosten)
 add('ziel','Monatliches Rohertragsziel',r?.roh,u.bedarf)
 add('wochenrate','Stundenrate der ausgewählten Woche',u.fehlend===0?u.rate:null,u.zielrate)
 const known=checks.filter(c=>c.ratio!==null)
 const actions=empfehlungen(r,{stunden:u.monat}).map(x=>({...x,quelle:'Abgeschlossener Monat'}))
 if(!r)actions.push({id:'monat',prioritaet:1,titel:'Monatsdaten fehlen',massnahme:'Abgeschlossenen Monat laden und prüfen.',quelle:'Datenqualität'})
 if(u.fehlend>0)actions.push({id:'wochen-ek',prioritaet:1,titel:'Einkaufspreise der Woche fehlen',massnahme:'Einkaufspreise ergänzen, bevor die Stundenrate bewertet wird.',quelle:'Ausgewählte Woche'})
 if(checks[2].ratio!==null&&checks[2].ratio<1)actions.push({id:'wochenrate',prioritaet:2,titel:'Wochenrate unter Ziel',massnahme:'Zeitabgrenzung und Auftragsmix prüfen.',quelle:'Ausgewählte Woche'})
 if(checks.some(c=>!valid(c.target)||c.target<=0))actions.push({id:'plan',prioritaet:2,titel:'Planwerte fehlen oder sind null',massnahme:'Ziele in den Einstellungen prüfen.',quelle:'Planung'})
 return {checks,coverage:known.length,score:known.length===checks.length?Math.round(100*known.reduce((s,c)=>s+Math.max(0,Math.min(1,c.ratio)),0)/known.length):null,actions:actions.sort((a,b)=>a.prioritaet-b.prioritaet||a.id.localeCompare(b.id))}
}
export function briefing(model,month,day){return [`Unternehmer-Briefing ${day}`,`Abgeschlossener Monat: ${month}`,`Zielindex: ${model.score===null?'nicht verfügbar':model.score+' / 100'}`, ...model.checks.map(c=>`${c.label}: ${c.ratio===null?'nicht verfügbar':Math.round(c.ratio*100)+' %'}`),...model.actions.map(a=>`P${a.prioritaet} | ${a.quelle} | ${a.titel}: ${a.massnahme}`)].join('\n')}
