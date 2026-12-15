export function monatsvergleich(werte, ziel, jahr, heute) {
 const soll = ziel != null && Number.isFinite(Number(ziel)) && Number(ziel)>0 ? Number(ziel) : null
 const laufend = Number(heute.slice(0,4)) === jahr ? Number(heute.slice(5,7)) : Number(heute.slice(0,4)) > jahr ? 13 : 0
 return werte.map(w => {
  const monat=Number(w.monat), roh=Number(w.rohertrag), fehlend=Number(w.ohne_ek)
  const status=monat<laufend?'Abgeschlossen':monat===laufend?'Laufend':'Zukünftig'
  return {...w,monat,status,soll,abweichung:soll!==null&&fehlend===0&&status==='Abgeschlossen'&&Number.isFinite(roh)?Math.round((roh-soll)*100)/100:null}
 })
}
