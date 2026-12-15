export function retourenUebersicht(rows, heute) {
 const offen=rows.filter(r=>['offen','versandt'].includes(r.status))
 const sum=rs=>rs.reduce((s,r)=>s+Math.round(Number(r.betrag)*100),0)/100
 return {offen:sum(offen),pfand:sum(offen.filter(r=>r.art==='altteilpfand')),ueberfaellig:offen.filter(r=>r.frist<heute).length,gutgeschrieben:sum(rows.filter(r=>r.status==='gutgeschrieben'))}
}
export function retourenBetrag(value) {
 const s=String(value).trim().replace(',','.')
 if(!/^\d{1,9}(\.\d{1,2})?$/.test(s)||Number(s)<=0) throw new Error('Positiven Betrag mit maximal zwei Nachkommastellen eingeben.')
 return Number(s)
}
export const retourenFolge = status => ({offen:['versandt','abgelehnt'],versandt:['gutgeschrieben','abgelehnt']}[status]||[])
