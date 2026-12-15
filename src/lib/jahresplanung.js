const n=v=>v==null||String(v).trim()===''||!Number.isFinite(Number(v))||Number(v)<0?null:Number(v)
const r=v=>Math.round((v+Number.EPSILON)*100)/100
export function jahresplanung(firma, s={}) {
 const tage=['mo','di','mi','do','fr','sa','so'].map(t=>n(firma?.['arbeitszeit_'+t]))
 const [wochen,fix,lohn,ziel]=['plan_arbeitswochen_jahr','plan_fixkosten_monat','plan_unternehmer_stunde','plan_ueberschuss_monat'].map(k=>n(firma?.[k]))
 const [ausfall,prod,rate,tilgung,invest]=['ausfall','produktivitaet','rate','tilgung','invest'].map(k=>n(s[k]))
 if ([...tage,wochen,fix,lohn,ziel,ausfall,prod,rate,tilgung,invest].some(v=>v===null)||tage.some(v=>v>24)||wochen<=0||wochen>52||ausfall>wochen||prod>100) return null
 const anwesenheit=tage.reduce((a,b)=>a+b,0)*(wochen-ausfall), produktiv=anwesenheit*prod/100
 const roh=produktiv*rate, kosten=fix*12+anwesenheit*lohn, ergebnis=roh-kosten
 return {anwesenheit:r(anwesenheit),produktiv:r(produktiv),roh:r(roh),kosten:r(kosten),ergebnis:r(ergebnis),ziel:r(ziel*12),zielabweichung:r(ergebnis-ziel*12),rest:r(ergebnis-tilgung-invest),mindest:produktiv>0?r(kosten/produktiv):null,zielrate:produktiv>0?r((kosten+ziel*12)/produktiv):null}
}
