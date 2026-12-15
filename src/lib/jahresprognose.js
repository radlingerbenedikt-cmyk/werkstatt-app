import {biZeitraum} from './businessintelligence.js'
const n=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v)
export function jahresprognose(rows,monate,faktoren,fix,ziel){
 const a=biZeitraum(rows,monate,null), k=n(fix), z=n(ziel)
 if(!a||a.umsatz===null||a.umsatz<0||!Array.isArray(faktoren)||faktoren.length!==3)return null
 const f=faktoren.map(n)
 if(f.some(v=>v===null||v<0||v>300)||f[0]>f[1]||f[1]>f[2])return null
 const rest=12-monate
 return {ist:a,rest,szenarien:f.map(v=>{
 const faktor=1+rest/monate*v/100, umsatz=a.umsatz*faktor, roh=a.roh===null?null:a.roh*faktor
 return {umsatz,roh,ueberschuss:roh!==null&&k!==null&&k>=0?roh-12*k:null,zielquote:roh!==null&&z>0?100*roh/(12*z):null}
 })}
}
