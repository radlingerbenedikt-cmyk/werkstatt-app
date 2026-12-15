// Nur Hinweise, keine Schreiboperationen. Zeitbasis ist der geladene Datenstand.
export function werkstattaufgaben(auftraege, freigaben, rechnungen, jetzt) {
 const t=+new Date(jetzt), result=[]
 const storniert=new Set(rechnungen.filter(r=>r.typ==='storno'&&r.status==='festgeschrieben').map(r=>r.storno_von_id))
 const fakturiert=new Set(rechnungen.filter(r=>r.typ==='rechnung'&&r.status==='festgeschrieben'&&!storniert.has(r.id)).map(r=>r.auftrag_id))
 for(const a of auftraege){
  const add=(art,prioritaet,text)=>result.push({id:`${a.id}:${art}`,auftrag_id:a.id,art,prioritaet,text,titel:a.fahrzeug?.kennzeichen||a.auftragsnr})
  if(a.status!=='fertig'){
   const offen=freigaben.filter(f=>f.auftrag_id===a.id&&f.status==='offen')
   if(offen.length) add('freigabe',1,offen.some(f=>f.gueltig_bis&&+new Date(f.gueltig_bis)<=t)?'Offene Freigabe abgelaufen – prüfen':'Offene Kundenfreigabe prüfen')
   if(a.ueber) add('termin',1,'Geplanter Fertigstellungstermin überschritten')
  }
  if(a.status==='fertig'){
   if(!fakturiert.has(a.id)) add('rechnung',2,'Keine aktive festgeschriebene Rechnung gefunden – prüfen')
   if(a.abholung&&+new Date(a.abholung)<t) add('abholung',2,'Geplanter Abholtermin überschritten – Abholung prüfen')
   if(!a.benachrichtigt_am) add('nachricht',2,'Keine Abholbenachrichtigung dokumentiert')
  }
  if(['in_arbeit','fertig'].includes(a.status)&&!a.laeuft&&a.ist===0) add('zeit',3,'Keine Arbeitszeit erfasst – prüfen')
 }
 return result.sort((a,b)=>a.prioritaet-b.prioritaet||a.id.localeCompare(b.id))
}
