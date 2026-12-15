export const REGELN={rechnung:'Überfällige offene Posten',material:'Artikel mit Fehlbestand',freigabe:'Offene Kundenfreigaben',retoure:'Überfällige Rückgaben',abholung:'Fertige Fahrzeuge ohne Nachricht',termin:'Überschrittene Termine'}
export const ZIELE={rechnung:'/mahnwesen',material:'/bestellungen',freigabe:'/leitstand',retoure:'/retouren',abholung:'/halle',termin:'/leitstand'}
export function regelValid(r){return !!r&&Object.hasOwn(REGELN,r.art)&&Number.isInteger(r.grenze)&&r.grenze>=1&&r.grenze<=1000&&typeof r.aktiv==='boolean'}
export function regelnLesen(storage,key){try{const a=JSON.parse(storage.getItem(key));return Array.isArray(a)?a.filter(regelValid).slice(0,30):[]}catch{return []}}
export function regelPruefen(r,werte){if(!regelValid(r)||!r.aktiv)return {status:'inaktiv'};const n=werte[r.art];if(!Number.isInteger(n)||n<0)return {status:'unbekannt'};return {status:n>=r.grenze?'treffer':'kein Treffer',anzahl:n,ziel:ZIELE[r.art]}}
export function regelWerte({posten,material,aufgaben,retouren,heute}){return {
 rechnung:Array.isArray(posten)?posten.filter(p=>Number(p.offen)>0&&Number(p.tage_ueberfaellig)>0).length:null,
 material:Array.isArray(material)?material.filter(m=>m.fehlt!==null&&Number(m.fehlt)>0).length:null,
 freigabe:Array.isArray(aufgaben)?aufgaben.filter(a=>a.art==='freigabe').length:null,
 abholung:Array.isArray(aufgaben)?aufgaben.filter(a=>a.art==='nachricht').length:null,
 termin:Array.isArray(aufgaben)?aufgaben.filter(a=>a.art==='termin').length:null,
 retoure:Array.isArray(retouren)?retouren.filter(r=>['offen','versandt'].includes(r.status)&&r.frist&&r.frist<heute).length:null}}
