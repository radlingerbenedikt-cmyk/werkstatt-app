import {fleetCost,fleetUtil,fleetService,fleetMaintenance} from './fleetpro.js'
import {energy,meter,airSavings,downtime} from './workshopiot.js'
const shapes={fuhrpark:{x:['count','years','km','price','residual','annual','lease','upfront','end'],u:['available','used'],v:['fee','visits','material','hours','rate'],m:['current','next','annual']},energie:{e:['power','hours','days','price','percent'],m:['start','end','days'],d:['hours','rate']}}
const numeric=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0
export function restorePlan(art,data){
 if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Ungültiger Planungsstand')
 if(art==='betriebsmittel'){
  if(!Array.isArray(data.rows)||data.rows.length>100)throw Error('Ungültige Betriebsmittelliste')
  const ids=new Set();return {rows:data.rows.map(r=>{if(!r||!Number.isSafeInteger(r.id)||r.id<1||ids.has(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>100||typeof r.due!=='string'||(r.due!==''&&(!/^\d{4}-\d{2}-\d{2}$/.test(r.due)||!Number.isFinite(Date.parse(r.due))||new Date(r.due).toISOString().slice(0,10)!==r.due)))throw Error('Ungültiges Betriebsmittel');ids.add(r.id);return {id:r.id,name:r.name,due:r.due}})}
 }
 const shape=shapes[art];if(!shape)throw Error('Wiederherstellung nicht unterstützt')
 const out={};for(const [group,keys] of Object.entries(shape)){out[group]={};for(const k of keys){const v=data[group]?.[k];if(!numeric(v))throw Error('Ungültiges Feld: '+k);out[group][k]=Number(v)}}
 const {x,u,v,m,e,d}=out;
 if(art==='fuhrpark'&&(!fleetCost(x)||!fleetUtil(x.count,u.available,u.used)||!fleetService(x.count,v.fee,v.visits,v.material,v.hours,v.rate)||!fleetMaintenance(m.current,m.next,m.annual)))throw Error('Ungültiges Fuhrparkszenario')
 if(art==='energie'&&(!energy(e.power,e.hours,e.days,e.price)||!airSavings(e.power,e.hours,e.days,e.price,e.percent)||!meter(m.start,m.end,m.days,e.price)||downtime(d.hours,d.rate)===null))throw Error('Ungültiges Energieszenario')
 return out
}
export function searchPlans(rows,query,art=''){const q=String(query??'').trim().toLocaleLowerCase('de-DE');return rows.filter(r=>(!art||r.art===art)&&(!q||`${r.titel} ${r.art}`.toLocaleLowerCase('de-DE').includes(q)))}
