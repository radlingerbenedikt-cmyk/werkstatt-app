import { zahlLesen } from './zahl.js'
export function retourenUebersicht(rows, heute) {
 const offen=rows.filter(r=>['offen','versandt'].includes(r.status))
 const sum=rs=>rs.reduce((s,r)=>s+Math.round(Number(r.betrag)*100),0)/100
 return {offen:sum(offen),pfand:sum(offen.filter(r=>r.art==='altteilpfand')),ueberfaellig:offen.filter(r=>r.frist<heute).length,gutgeschrieben:sum(rows.filter(r=>r.status==='gutgeschrieben'))}
}
export function retourenBetrag(value) {
 const n=zahlLesen(value)
 if(!(n>0&&n<1e9)||Math.abs(n*100-Math.round(n*100))>1e-6) throw new Error('Positiven Betrag mit maximal zwei Nachkommastellen eingeben.')
 return n
}
export const retourenFolge = status => ({offen:['versandt','abgelehnt'],versandt:['gutgeschrieben','abgelehnt']}[status]||[])
