export const module = [
 ['drehmoment','Anzugsdrehmomente','Bauteil / Schraube','Drehmoment (Nm), Drehwinkel, Reihenfolge, Erneuerung'],
 ['diagnose','Diagnose und Fehlercodes','Fehlercode / Steuergerät','Befund, Prüfbedingungen, Diagnoseergebnis'],
 ['reparatur','Reparaturanleitungen','Arbeitsvorgang','Dokumentverweis, Arbeitsschritte, Sicherheitshinweise'],
 ['service','Serviceinformationen und Rückrufe','Dokumentnummer / Aktion','Geltungsbereich, Status, Herstellerhinweis'],
 ['arbeitszeit','Arbeitszeitvorgaben','Arbeitsvorgang','Umfang, Ausschlüsse, Zeitquelle'],
 ['wissen','Technisches Wissensarchiv','Thema','Erfahrungswissen, Grenzen, Dokumentverweis']
]
export function technikEintrag(f){
 if(!module.some(m=>m[0]===f.art))throw Error('Kategorie ungültig')
 const t=(k,max)=>{const s=String(f[k]??'').trim();if(!s||s.length>max)throw Error(k+' erforderlich / zu lang');return s}
 const raw=String(f.minuten??'').trim();let minuten=null
 if(raw){if(f.art!=='arbeitszeit'||!/^\d+$/.test(raw)||Number(raw)<1||Number(raw)>100000)throw Error('Arbeitszeit ungültig');minuten=Number(raw)}
 return {p_art:f.art,p_titel:t('titel',150),p_inhalt:t('inhalt',5000),p_quelle:t('quelle',500),p_minuten:minuten}
}
export function aktuelleTechnik(rows){const seen=new Set();return rows.filter(r=>{const k=JSON.stringify([r.art,r.titel.trim().toLowerCase()]);if(seen.has(k))return false;seen.add(k);return true})}
export function technikQualitaet(rows){return aktuelleTechnik(rows).map(r=>({...r,pruefstatus:!r.quelle?.trim()?'Quelle fehlt':r.art==='arbeitszeit'&&r.minuten==null?'Zeit fehlt':'Manuelle Quellenprüfung erforderlich'}))}
