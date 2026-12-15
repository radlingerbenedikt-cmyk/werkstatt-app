export function lagerAnalyse(rows, tage = 180, jetzt = Date.now()) {
  const wert = a => Math.max(0, Math.round(Number(a.lagerwert_ek || 0)*100))
  const sortiert = rows.filter(a => Number(a.bestand)>0).slice().sort((a,b)=>wert(b)-wert(a))
  const gesamt = sortiert.reduce((s,a)=>s+wert(a),0)
  let kumuliert=0
  const artikel=sortiert.map(a=>{
    const w=wert(a)
    const anteil=gesamt ? kumuliert/gesamt : 1
    kumuliert+=w
    const datum=Date.parse(a.letzter_verkauf)
    const zugang=Date.parse(a.letzter_zugang)
    const letzteAktivitaet=Math.max(Number.isFinite(datum)?datum:-Infinity,Number.isFinite(zugang)?zugang:-Infinity)
    return {...a, abc:anteil<.8?'A':anteil<.95?'B':'C', wert:w/100,
      inaktiv:Number.isFinite(letzteAktivitaet) && jetzt-letzteAktivitaet>=tage*86400000,
      unbekannt:!Number.isFinite(letzteAktivitaet),
      reichweite:Number(a.absatz_365)>0?Number(a.bestand)/Number(a.absatz_365)*365:null}
  })
  const inaktiv=artikel.filter(a=>a.inaktiv)
  return {artikel, gesamt:gesamt/100, inaktiv, gebunden:inaktiv.reduce((s,a)=>s+wert(a),0)/100}
}
