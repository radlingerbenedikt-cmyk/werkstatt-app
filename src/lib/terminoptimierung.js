// Minutenintervalle innerhalb eines Werkstatttages; Ende exklusiv.
export function freieTermine({beginn, ende, dauer, puffer=0, raster=15, buehnen=[], belegt=[], fruehestens=0}) {
  if (![beginn,ende,dauer,puffer,raster,fruehestens].every(Number.isFinite) || beginn<0 || ende>1440 || ende<=beginn || dauer<=0 || puffer<0 || raster<1) return []
  const result=[]
  for(const b of buehnen) {
    const relevant=belegt.filter(x=>!x.buehne_id || x.buehne_id===b.id)
    if(relevant.some(x=>!Number.isFinite(x.start)||!Number.isFinite(x.ende)||x.ende<=x.start)) continue
    for(let start=beginn+Math.max(0,Math.ceil((fruehestens-beginn)/raster))*raster;start+dauer+puffer<=ende;start+=raster) {
      if(relevant.some(x=>start<x.ende+puffer && start+dauer+puffer>x.start)) continue
      result.push({start,ende:start+dauer,buehne_id:b.id,name:b.name})
    }
  }
  return result.sort((a,b)=>a.start-b.start || String(a.name).localeCompare(String(b.name),'de'))
}
