export const MERKMALE = {motor:'Motorvariante',getriebe:'Getriebe / Code',antrieb:'Antrieb',leistung:'Leistung (kW)',hubraum:'Hubraum (cm³)',abgasnorm:'Abgasnorm',variante:'Typ / Variante'}
export function technikEingabe(merkmal,wert,quelle){
 if(!Object.hasOwn(MERKMALE,merkmal)) throw new Error('Unbekanntes Merkmal')
 if(typeof wert!=='string'||!wert.trim()||wert.trim().length>200) throw new Error('Wert angeben (max. 200 Zeichen)')
 if(typeof quelle!=='string'||!quelle.trim()||quelle.trim().length>500) throw new Error('Quelle angeben (max. 500 Zeichen)')
 return {p_merkmal:merkmal,p_wert:wert.trim(),p_quelle:quelle.trim()}
}
