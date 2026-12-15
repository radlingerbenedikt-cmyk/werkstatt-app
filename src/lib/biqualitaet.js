import {umsatzanalyse} from './umsatzanalyse.js'
const n=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))?Number(v):null
export function biQualitaet(rows,detail,monat){
 const checks=[]; const add=(name,ok,hinweis)=>checks.push({name,ok,hinweis})
 const list=Array.isArray(rows)?rows:[]; const matches=list.filter(r=>Number(r?.monat)===monat)
 const r=matches.length===1?matches[0]:null
 add('Eindeutiger Monatsdatensatz',!!r,'Monatsdaten fehlen oder sind doppelt.')
 const a=umsatzanalyse(detail,0,0)
 add('Rechnungs- und Positionssummen',a?.differenz===0,'Positionssummen fehlen oder weichen ab.')
 const gleich=(x,y)=>n(x)!==null&&n(y)!==null&&Math.round(n(x)*100)===Math.round(n(y)*100)
 add('Umsatzabgleich beider Schnittstellen',gleich(r?.umsatz,detail?.umsatz),'Nettoumsätze fehlen oder unterscheiden sich.')
 add('Einkaufspreise vollständig',n(r?.ohne_ek)===0&&n(detail?.fehlend)===0,'Fehlende oder unbekannte Einkaufspreise.')
 add('Rohertragsabgleich',n(r?.ohne_ek)===0&&gleich(r?.rohertrag,a?.roh),'Roherträge fehlen oder unterscheiden sich; Kostendefinition prüfen.')
 const v=n(r?.verkaufte_minuten),i=n(r?.ist_minuten)
 add('Zeitdaten plausibel',v!==null&&i!==null&&v>=0&&i>=0&&!(v>0&&i===0),'Negative, fehlende oder nicht zuordenbare Zeitdaten; Stornos und Zeitabgrenzung prüfen.')
 return checks
}
