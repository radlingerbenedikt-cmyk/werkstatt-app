const n=v=> (typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))&&Number(v)>=0?Number(v):null
export function produktivitaet(zeile,arbeit,anwesenheit,satz){
 const a=n(anwesenheit), p=n(zeile?.ist_minuten), v=n(zeile?.verkaufte_minuten), s=n(satz), u=n(arbeit)
 const produktiv=p===null?null:p/60, verkauft=v===null?null:v/60
 const plausibel=a!==null&&produktiv!==null&&produktiv<=a
 const frei=plausibel?a-produktiv:null
 return {anwesenheit:a,produktiv,verkauft,plausibel,frei,auslastung:plausibel&&a>0?100*produktiv/a:null,verkaufsquote:a>0&&verkauft!==null?100*verkauft/a:null,effizienz:produktiv>0&&verkauft!==null?100*verkauft/produktiv:null,effektiv:produktiv>0&&u!==null?u/produktiv:null,jeAnwesenheit:a>0&&u!==null?u/a:null,potenzial:frei!==null&&s!==null?frei*s:null}
}
