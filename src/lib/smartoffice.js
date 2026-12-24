import { zahlLesen } from './zahl.js'
export const kategorien=['Rechnung','Lieferschein','Vertrag','Mahnung','Gutschrift','Sonstiges']
export function klassifizieren(p){const s=`${p.betreff||''} ${p.dateiname||''}`.toLowerCase();return [/mahnung|zahlungserinnerung/,/gutschrift/,/lieferschein/,/vertrag|kündigung/,/rechnung|invoice/].map((r,i)=>r.test(s)?['Mahnung','Gutschrift','Lieferschein','Vertrag','Rechnung'][i]:null).find(Boolean)||'Sonstiges'}
export function dubletten(rows){const counts=new Map();for(const r of rows){if(r.sha256)counts.set(r.sha256,(counts.get(r.sha256)||0)+1)}return rows.filter(r=>r.sha256&&counts.get(r.sha256)>1)}
export function fristStatus(d,heute){return !d?'Ohne Frist':d<heute?'Überfällig':d===heute?'Heute fällig':'Offen'}
export function cent(v){const n=zahlLesen(v),c=Math.round(n*100);if(n==null||n<0||n>=1e9||Math.abs(n*100-c)>1e-6)throw Error('Ungültiger Betrag');return c}
export function jahreskosten(rows){return rows.filter(r=>r.art==='ausgabe'&&r.status==='offen').reduce((s,r)=>s+Number(r.betrag_cent||0)*({monatlich:12,quartalsweise:4,jaehrlich:1}[r.intervall]||0),0)}
export function csvOffice(rows){const esc=v=>'"'+String(v??'').replace(/^[\s]*[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"';return [['Art','Titel','Status','Frist','Cent','Intervall'],...rows.map(r=>[r.art,r.titel,r.status,r.frist,r.betrag_cent,r.intervall])].map(r=>r.map(esc).join(';')).join('\r\n')}
