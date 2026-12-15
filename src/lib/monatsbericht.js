const n=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))?Number(v):null
export function monatsbericht(rows,previous,monat,vorMonat,ziel,kosten){
 const pick=(list,m)=>{if(!Array.isArray(list))return null;const r=list.filter(x=>Number(x.monat)===m);if(r.length!==1)return null;const x=r[0],u=n(x.umsatz),f=n(x.ohne_ek),roh=f===0?n(x.rohertrag):null,v=n(x.verkaufte_minuten),i=n(x.ist_minuten);return {u,roh,f,v:v>=0&&v!==null?v/60:null,i:i>=0&&i!==null?i/60:null,quote:i>0&&v!==null&&v>=0?100*v/i:null}}
 const a=pick(rows,monat),b=pick(previous,vorMonat);if(!a)return null
 const z=n(ziel),k=n(kosten),diff=(x,y)=>x!==null&&y!=null?x-y:null
 const abweichung=z>0?diff(a.roh,z):null, saldo=k!==null&&k>=0?diff(a.roh,k):null
 const hinweise=[]
 if(a.roh===null)hinweise.push('Rohertrag nicht belastbar: Einkaufs- oder Rechnungsdaten prüfen.')
 if(abweichung!==null&&abweichung<0)hinweise.push('Rohertragsziel unterschritten.')
 if(saldo!==null&&saldo<0)hinweise.push('Kalkulatorische Kostendeckung nicht erreicht.')
 if(a.quote!==null&&a.quote<100)hinweise.push('Verkaufte Stunden liegen unter erfassten Auftragsstunden; zeitliche Abgrenzung prüfen.')
 if(!b)hinweise.push('Vormonatsdaten fehlen.')
 return {...a,umsatzDelta:diff(a.u,b?.u),rohDelta:diff(a.roh,b?.roh),abweichung,saldo,hinweise}
}
