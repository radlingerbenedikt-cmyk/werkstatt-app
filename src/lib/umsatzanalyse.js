const cent = v => (typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number.isSafeInteger(Math.round(Number(v)*100)) ? Math.round(Number(v)*100) : null
export function umsatzanalyse(d,fix,weitere){
 if(!d)return null
 const [umsatz,arbeit,teile,sonstige,material,f,w]=[d.umsatz,d.arbeit,d.teile,d.sonstige,d.material,fix,weitere].map(cent)
 const differenz=[umsatz,arbeit,teile,sonstige].every(v=>v!==null)?umsatz-arbeit-teile-sonstige:null
 const roh=differenz===0&&material!==null&&d.fehlend!=null&&String(d.fehlend).trim()!==''&&Number(d.fehlend)===0?umsatz-material:null
 const ueberschuss=roh!==null&&f!==null&&f>=0&&w!==null&&w>=0?roh-f-w:null
 return {differenz:differenz===null?null:differenz/100,roh:roh===null?null:roh/100,ueberschuss:ueberschuss===null?null:ueberschuss/100,marge:umsatz>0&&ueberschuss!==null?100*ueberschuss/umsatz:null}
}
