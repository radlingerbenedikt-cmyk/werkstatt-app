export const arten=['energie','fuhrpark','betriebsmittel','ziel','massnahme']
export function planPayload(art,titel,daten){
 if(!arten.includes(art)||typeof titel!=='string'||!titel.trim()||titel.trim().length>120||!daten||typeof daten!=='object'||Array.isArray(daten)) throw new Error('Ungültiger Plan')
 const json=JSON.stringify(daten,(_,v)=>{if(typeof v==='number'&&!Number.isFinite(v))throw new Error('Ungültige Zahl');return v})
 if(new TextEncoder().encode(json).length>15000)throw new Error('Plan zu groß')
 return {p_art:art,p_titel:titel.trim(),p_daten:json}
}
