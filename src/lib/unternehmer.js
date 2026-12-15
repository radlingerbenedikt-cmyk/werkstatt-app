const zahl = v => v == null || v === '' || !Number.isFinite(Number(v)) || Number(v)<0 ? null : Number(v)
const rund = v => Math.round((v+Number.EPSILON)*100)/100
export function unternehmer(firma, k) {
 const tage=['mo','di','mi','do','fr','sa','so'].map(t=>zahl(firma?.['arbeitszeit_'+t]))
 const wochen=zahl(firma?.plan_arbeitswochen_jahr), fix=zahl(firma?.plan_fixkosten_monat), lohn=zahl(firma?.plan_unternehmer_stunde), ziel=zahl(firma?.plan_ueberschuss_monat)
 const monat=tage.every(t=>t!==null&&t<=24)&&wochen>0&&wochen<=52?tage.reduce((a,b)=>a+b,0)*wochen/12:null
 const kosten=monat!==null&&fix!==null&&lohn!==null?rund(fix+monat*lohn):null
 const bedarf=kosten!==null&&ziel!==null?rund(kosten+ziel):null
 const roh=k.liste.reduce((s,d)=>s+Number(d.zahlen.rohertrag),0)
 const fehlend=k.liste.reduce((s,d)=>s+Number(d.zahlen.ohne_ek),0)
 const rate=k.ist>0&&fehlend===0&&Number.isFinite(roh)?rund(roh/(k.ist/60)):null
 const verkauf=zahl(firma?.stundensatz_netto)
 return {monat:monat===null?null:rund(monat),kosten,bedarf,mindest:monat>0&&kosten!==null?rund(kosten/monat):null,zielrate:monat>0&&bedarf!==null?rund(bedarf/monat):null,roh:rund(roh),fehlend,rate,potenzial:k.frei!==null&&verkauf!==null?rund(k.frei/60*verkauf):null,prognose:rate!==null&&monat!==null?rund(rate*monat):null}
}
