// Unverbindliche Netto-Abstimmung, keine Rechnung oder Buchung.
export function kooperation(pauschale, richtung, positionen) {
 const cent=v=>{if(typeof v!=='string'&&typeof v!=='number'||String(v).trim()===''||!/^\d+(?:\.\d{1,2})?$/.test(String(v)))return null;const n=Math.round(Number(v)*100);return Number.isSafeInteger(n)&&n<=100000000000?n:null}
 const p=cent(pauschale)
 if(p===null||!['forderung','verbindlichkeit'].includes(richtung)||!Array.isArray(positionen))return null
 let forderung=richtung==='forderung'?p:0, verbindlichkeit=richtung==='verbindlichkeit'?p:0
 for(const z of positionen){const n=cent(z.betrag);if(n===null||!z.text?.trim()||!['forderung','verbindlichkeit'].includes(z.richtung))return null;if(z.richtung==='forderung')forderung+=n;else verbindlichkeit+=n}
 if(!Number.isSafeInteger(forderung)||!Number.isSafeInteger(verbindlichkeit))return null
 return {forderung:forderung/100,verbindlichkeit:verbindlichkeit/100,saldo:(forderung-verbindlichkeit)/100}
}
