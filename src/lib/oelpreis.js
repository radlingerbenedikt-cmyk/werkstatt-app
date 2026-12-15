const r2 = n => Math.round((n + Number.EPSILON)*100)/100
export function oelpreis(e) {
  const keys=['grundpreis','inklLiter','liter','aufpreis','qualitaet','ekLiter','filter','sonst','minimum','ust']
  if(keys.some(k=>e[k]==='' || e[k]==null || !Number.isFinite(Number(e[k])) || Number(e[k])<0)) return null
  const {grundpreis,inklLiter,liter,aufpreis,qualitaet,ekLiter,filter,sonst,minimum,ust}=Object.fromEntries(keys.map(k=>[k,Number(e[k])]))
  if(!liter || ust>100 || keys.some(k=>Number(e[k])>1000000)) return null
  const brutto=r2(grundpreis+Math.max(0,liter-inklLiter)*aufpreis+qualitaet)
  const netto=r2(brutto/(1+ust/100)), material=r2(liter*ekLiter+filter+sonst), db=r2(netto-material)
  const mindestpreis=Math.ceil(r2(material+minimum)*(1+ust/100)*100-1e-8)/100
  return {brutto,netto,material,db,mindestpreis,unterZiel:db<minimum}
}
