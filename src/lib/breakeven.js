import { aufrunden } from './aufrunden.js'
import {umsatzanalyse} from './umsatzanalyse.js'
const n=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null
export function breakeven(d,fix,lohn,rate,tage){
 const roh=umsatzanalyse(d,0,0)?.roh??null, f=n(fix), l=n(lohn), r=n(rate), t=n(tage)
 if(roh===null||f===null)return null
 const ziel=l===null?null:f+l
 const rest=z=>z===null?null:Math.max(0,z-roh)
 const stunden=z=>z!==null&&r>0?aufrunden(rest(z)/r*100)/100:null
 return {roh,fix:f,ziel,rest:rest(f),zielrest:rest(ziel),stunden:stunden(f),zielstunden:stunden(ziel),reserve:roh-f,quote:f>0?100*roh/f:null,tag:ziel!==null&&t>0?rest(ziel)/t:null}
}
