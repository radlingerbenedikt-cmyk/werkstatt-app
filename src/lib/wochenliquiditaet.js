const keys=['eingang','betrieb','steuer','tilgung','invest','entnahme']
function cents(v){if(v==null||String(v).trim()==='')return null;const n=Number(v);const c=Math.round(Math.abs(n)*100)*Math.sign(n);return Number.isSafeInteger(c)&&Math.abs(c)<=1e12?c:null}
export function wochenliquiditaet(start,reserve,wochen){
 let saldo=cents(start);const r=cents(reserve);if(saldo===null||r===null||r<0||!Array.isArray(wochen)||wochen.length!==13)return null
 const anfang=saldo;let minimum=saldo;const zeilen=[]
 for(const w of wochen){const a=keys.map(k=>cents(w?.[k]));if(a.some(v=>v===null||v<0))return null;const [ein,...aus]=a;const ausgang=aus.reduce((x,y)=>x+y,0);saldo+=ein-ausgang;minimum=Math.min(minimum,saldo);zeilen.push({eingang:ein/100,ausgang:ausgang/100,saldo:saldo/100,luecke:Math.max(0,r-saldo)/100})}
 return {zeilen,ende:saldo/100,minimum:minimum/100,reservebedarf:Math.max(0,r-minimum)/100,veraenderung:(saldo-anfang)/100,ersteEngpasswoche:anfang<r?0:(zeilen.findIndex(z=>z.luecke>0)+1||null)}
}
export function wochenDatum(start,i){if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isInteger(i)||i<0||i>13)return null;const d=new Date(start+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==start)return null;d.setUTCDate(d.getUTCDate()+7*i);return d.toISOString().slice(0,10)}
