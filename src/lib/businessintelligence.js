const zahl = v => !(typeof v==='number'||typeof v==='string'&&v.trim()!=='') || !Number.isFinite(Number(v)) ? null : Number(v)
const sum = (rows,key) => rows.some(r=>zahl(r[key])===null) ? null : rows.reduce((s,r)=>s+zahl(r[key]),0)
export function biZeitraum(rows, monate, ziel) {
 if (!Number.isInteger(monate)||monate<1||monate>12||!Array.isArray(rows)) return null
 const r=rows.filter(x=>Number(x.monat)>=1&&Number(x.monat)<=monate)
 if(r.length!==monate||new Set(r.map(x=>Number(x.monat))).size!==monate||r.some(x=>!Number.isInteger(Number(x.monat)))) return null
 const umsatz=sum(r,'umsatz'), fehlend=r.every(x=>Number.isInteger(zahl(x.ohne_ek))&&zahl(x.ohne_ek)>=0)?sum(r,'ohne_ek'):null, roh=fehlend===0?sum(r,'rohertrag'):null
 const verkauft=sum(r,'verkaufte_minuten'), ist=sum(r,'ist_minuten'), z=zahl(ziel)
 return {umsatz,roh,fehlend,verkauft,ist,quote:ist>0&&verkauft!==null&&verkauft>=0?100*verkauft/ist:null,rate:ist>0&&roh!==null?60*roh/ist:null,zielquote:z>0&&roh!==null?100*roh/(z*monate):null,marge:umsatz>0&&roh!==null?100*roh/umsatz:null}
}
export function biVeraenderung(aktuell,vorjahr){return aktuell!==null&&vorjahr>0?100*(aktuell-vorjahr)/vorjahr:null}
