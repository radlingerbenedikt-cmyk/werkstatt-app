import { zahlLesen } from './zahl.js'
export const arten=['Motoröl','Getriebeöl','Differentialöl','Kühlmittel','Bremsflüssigkeit','Kältemittel','Sonstiges']
export function betriebsstoff(f){
 if(!arten.includes(f.art)) throw Error('Betriebsstoffart ungültig')
 const text=(k,max)=>{const v=String(f[k]??'').trim();if(!v||v.length>max)throw Error(k+' erforderlich / zu lang');return v}
 const menge=zahlLesen(f.menge)
 if(menge!==null&&(!Number.isFinite(menge)||menge<=0||menge>100000||!['l','ml','g','kg'].includes(f.einheit)))throw Error('Menge oder Einheit ungültig')
 return {p_art:f.art,p_bereich:text('bereich',150),p_freigabe:text('freigabe',300),p_quelle:text('quelle',500),p_menge:menge,p_einheit:menge===null?null:f.einheit}
}
