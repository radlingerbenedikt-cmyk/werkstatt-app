import { aufrunden } from './aufrunden.js'
const n=v=>v===null||v===undefined||String(v).trim()===''?NaN:Number(v)
const valid=(...v)=>v.every(x=>Number.isFinite(x)&&x>=0)
export function performance(orders,material){
 const blocked=new Set((material||[]).flatMap(m=>m.auftraege||[]))
 const rows=orders.filter(a=>['angenommen','in_arbeit'].includes(a.status)).map(a=>({...a,blocked:blocked.has(a.id),delta:a.soll>0?a.ist-a.soll:null,remaining:a.soll>0?Math.max(0,a.soll-a.ist):null}))
 rows.sort((a,b)=>Number(a.blocked)-Number(b.blocked)||Number(b.laeuft)-Number(a.laeuft)||Number(b.ueber)-Number(a.ueber)||(Date.parse(a.termin)||Infinity)-(Date.parse(b.termin)||Infinity)||String(a.id).localeCompare(String(b.id)))
 return {rows,blocked:rows.filter(a=>a.blocked).length,running:rows.filter(a=>a.laeuft).length,unknown:rows.filter(a=>a.remaining===null).length,remaining:rows.reduce((s,a)=>s+(a.remaining??0),0),over:rows.filter(a=>a.delta>0).length}
}
export function capacityScenario(s){
 const [lifts,staff,hours,days,util,load,recorded]=['lifts','staff','hours','days','util','load','recorded'].map(k=>n(s[k]))
 if(!valid(lifts,staff,hours,days,util,load,recorded)||!Number.isInteger(lifts)||!Number.isInteger(staff)||hours>24||days>31||util>100)return null
 const lift=lifts*hours*days, labor=staff*hours*days, effective=Math.min(lift,labor)*util/100
 return {lift,labor,effective,loadRatio:effective?load/effective*100:null,gap:Math.max(0,load-effective),unrecorded:Math.max(0,labor-recorded),overRecorded:Math.max(0,recorded-labor),required:hours*days*util?aufrunden(load/(hours*days*util/100)):null,bottleneck:lift<labor?'Hebebühnen':labor<lift?'Personal':'Gleichstand'}
}
export function reworkScenario(s){const [hours,rate,parts]=['hours','rate','parts'].map(k=>n(s[k]));return valid(hours,rate,parts)?{labor:hours*rate,total:hours*rate+parts}:null}
export function toolScenario(s){const [price,annual,uses,minutes,rate]=['price','annual','uses','minutes','rate'].map(k=>n(s[k]));if(!valid(price,annual,uses,minutes,rate))return null;const benefit=uses*minutes/60*rate-annual;return {benefit,payback:benefit>0?price/benefit:null}}
