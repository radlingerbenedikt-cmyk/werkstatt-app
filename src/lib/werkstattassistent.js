// Hinweise aus vorhandenen Daten, keine Schreiboperationen.
export function werkstattassistent({aufgaben, material, auftraege, posten}) {
 const hinweise=[]
 const add=(id,prioritaet,text,ziel)=>hinweise.push({id,prioritaet,text,ziel})
 for(const a of aufgaben||[]) add(a.id,a.prioritaet,`${a.titel}: ${a.text}`,`/halle/${a.auftrag_id}`)
 for(const m of material||[]) {
  const heute=(auftraege||[]).some(a=>a.heute&&a.status!=='fertig'&&m.auftraege.includes(a.id))
  add(`material:${m.artikel.id}`,heute?1:2,`${m.artikel.bezeichnung}: ${m.fehlt===null?'Bestand unbekannt':`rechnerisch ${m.fehlt} ${m.artikel.einheit} fehlen`}${heute?' – heutiger Auftrag betroffen':''}. Bestand und Bestellungen prüfen.`, '/bestellungen')
 }
 for(const a of auftraege||[]) if(a.zeitUeber) add(`planzeit:${a.id}`,2,`${a.fahrzeug?.kennzeichen||a.auftragsnr}: Planzeit überschritten – Aufwand und Kundenfreigabe prüfen.`,`/halle/${a.id}`)
 if(Array.isArray(posten)) {
  const offen=posten.filter(p=>Number(p.tage_ueberfaellig)>0&&Number(p.offen)>0)
  if(offen.length) add('zahlungen',1,`${offen.length} überfällige offene Posten – Zahlungseingänge und Mahnwesen prüfen.`, '/mahnwesen')
 }
 return {hinweise:hinweise.sort((a,b)=>a.prioritaet-b.prioritaet||a.id.localeCompare(b.id)),unvollstaendig:![aufgaben,material,auftraege,posten].every(Array.isArray)}
}
