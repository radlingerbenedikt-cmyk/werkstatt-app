/** Je Arbeit nur der neueste Eintrag, das Dringendste zuerst */
export function aktuelleWartung(rows = []) {
  const m = new Map()
  for (const r of rows) { const k = r.arbeit.trim().toLowerCase(), da = m.get(k); if (!da || r.erstellt_am > da.erstellt_am) m.set(k, r) }
  return [...m.values()].sort((a, b) => (a.faellig_am || '9999').localeCompare(b.faellig_am || '9999') || (a.faellig_km ?? 1e9) - (b.faellig_km ?? 1e9))
}
export function wartungsstatus(r, heute, km, kmDatum){
 const date=r.faellig_am||null, limit=r.faellig_km??null
 const known=km!=null&&km!==''&&Number.isFinite(Number(km))&&!!kmDatum&&kmDatum<=heute
 if(date&&date<=heute||limit!==null&&known&&Number(km)>=Number(limit)) return 'Fällig'
 if(date&&(Date.parse(date)-Date.parse(heute))/86400000<=30||limit!==null&&known&&Number(limit)-Number(km)<=1000) return 'Bald fällig'
 if(limit!==null&&!known) return 'Kilometerstand fehlt'
 return limit!==null?'Nach letztem km-Stand offen':'Offen'
}
export function naechsteWartung(datum,km,monate,intervallKm){
 const integer=(v)=>v!==''&&v!=null&&Number.isSafeInteger(Number(v))&&Number(v)>=0
 if(monate!==''&&(!integer(monate)||Number(monate)<1||Number(monate)>120)) throw Error('Monate: 1–120')
 if(intervallKm!==''&&(!integer(intervallKm)||Number(intervallKm)<1||Number(intervallKm)>1000000)) throw Error('Kilometerintervall ungültig')
 if(!monate&&!intervallKm) throw Error('Mindestens ein Intervall erforderlich')
 let date=null, nextKm=null
 if(monate){if(!/^\d{4}-\d{2}-\d{2}$/.test(datum)||!Number.isFinite(Date.parse(datum))||new Date(datum).toISOString().slice(0,10)!==datum) throw Error('Wartungsdatum erforderlich');const d=new Date(datum);const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+Number(monate));const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));date=d.toISOString().slice(0,10)}
 if(intervallKm){if(!integer(km)||Number(km)+Number(intervallKm)>10000000) throw Error('Wartungskilometerstand erforderlich');nextKm=Number(km)+Number(intervallKm)}
 return {p_faellig_am:date,p_faellig_km:nextKm}
}
