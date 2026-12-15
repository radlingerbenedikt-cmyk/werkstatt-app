// Local planning only: no customer data, no cross-company transport.
export const arten=['Standorttermin','Hebebühne','Werkzeug','Übergabe','Abstimmung']
export function pruefeEintrag(e){
 if(!e||!arten.includes(e.art)||!['Eigener Betrieb','Partnerbetrieb'].includes(e.betrieb)) return false
 if(typeof e.ressource!=='string'||!e.ressource.trim()||e.ressource.length>80) return false
 if(!/^\d{4}-\d{2}-\d{2}$/.test(e.tag)||!Number.isFinite(Date.parse(e.tag))||new Date(e.tag).toISOString().slice(0,10)!==e.tag) return false
 const zeit=x=>typeof x==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(x)
 return zeit(e.von)&&zeit(e.bis)&&e.von<e.bis
}
export function konflikte(rows){
 const result=[]
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
 const a=rows[i],b=rows[j]; if(!pruefeEintrag(a)||!pruefeEintrag(b))continue
 if(a.tag===b.tag&&a.ressource.trim().toLowerCase()===b.ressource.trim().toLowerCase()&&a.von<b.bis&&b.von<a.bis)result.push([i,j])
 }return result
}
export function kostenanteil(betrag,anteil){
 if(String(betrag).trim()===''||String(anteil).trim()==='')return null
 const b=Number(betrag),a=Number(anteil);if(!Number.isFinite(b)||b<0||b>1e8||!Number.isFinite(a)||a<0||a>100)return null
 const cents=Math.round(b*100), own=Math.round(cents*a/100);return {eigen:own/100,partner:(cents-own)/100}
}
export function freigabeEntwurf(rows){
 if(!Array.isArray(rows)||!rows.every(pruefeEintrag))throw new Error('Ungültige Standortdaten')
 return JSON.stringify({schema:1,typ:'Unverbindlicher Standortplan',zeitzone:'Europe/Berlin',termine:rows.map(({art,betrieb,ressource,tag,von,bis})=>({art,betrieb,ressource,tag,von,bis}))},null,2)
}
