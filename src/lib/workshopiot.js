const valid=x=>x!==''&&x!=null&&Number.isFinite(Number(x))&&Number(x)>=0
export function energy(power,hours,days,price){if(![power,hours,days,price].every(valid)||hours>24||days>366)return null;const kwh=power*hours*days;return {kwh,cost:kwh*price}}
export function meter(start,end,days,price){if(![start,end,days,price].every(valid)||end<Number(start)||days<=0)return null;const kwh=end-start;return {kwh,daily:kwh/days,cost:kwh*price}}
export function airSavings(power,hours,days,price,percent){const e=energy(power,hours,days,price);if(!e||!valid(percent)||percent>100)return null;return { ...e,savedKwh:e.kwh*percent/100,savedCost:e.cost*percent/100}}
const date=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?+d:null}
export function maintenance(rows,today){const t=date(today);if(t===null)return null;return rows.map(r=>{const d=date(r.due);const days=d===null?null:(d-t)/86400000;return {...r,days,status:days===null?'offen':days<=0?'fällig':days<=30?'bald':'geplant'}}).sort((a,b)=>(a.days??Infinity)-(b.days??Infinity))}
export function downtime(hours,rate){return [hours,rate].every(valid)?hours*rate:null}
