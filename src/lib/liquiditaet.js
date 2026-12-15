const r2=v=>Math.sign(v)*Math.round((Math.abs(v)+Number.EPSILON)*100)/100
export function liquiditaet(start,reserve,monate){
 const parse=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))?null:Number(v)
 let saldo=parse(start); const min=parse(reserve)
 if(saldo===null||min===null||min<0||monate.length!==12)return null
 const anfang=saldo; const zeilen=[]
 for(const m of monate){
  const werte=['eingang','betrieb','steuer','tilgung','invest','entnahme'].map(k=>parse(m[k]))
  if(werte.some(v=>v===null||v<0))return null
  const [eingang,...aus]=werte.map(r2), ausgang=r2(aus.reduce((a,b)=>a+b,0)), netto=r2(eingang-ausgang)
  saldo=r2(saldo+netto); zeilen.push({eingang,ausgang,netto,saldo,luecke:r2(Math.max(0,min-saldo))})
 }
 return {zeilen,ende:saldo,veraenderung:r2(saldo-anfang),minimum:Math.min(anfang,...zeilen.map(z=>z.saldo)),reservebedarf:r2(Math.max(0,min-anfang,...zeilen.map(z=>z.luecke)))}
}
