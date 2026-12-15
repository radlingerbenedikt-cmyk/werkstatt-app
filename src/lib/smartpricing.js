const read=(s,keys)=>{if(keys.some(k=>s[k]==null||String(s[k]).trim()===''||!Number.isFinite(+s[k])||+s[k]<0||+s[k]>1e7))return null;return Object.fromEntries(keys.map(k=>[k,+s[k]]))}
const cent=n=>Math.round(n*100)/100
export function smartpricing(s){
 const a=read(s,['ek','aufschlag','minuten','satz','variabel','ziel','rabatt','ust','saison','auslastung','kapazitaet']);
 if(!a||a.rabatt>=100||a.ust>100||a.auslastung>100||a.saison>200||a.kapazitaet===0)return null;
 const kosten=cent(a.ek+a.minuten/60*a.variabel), basis=cent(a.ek*(1+a.aufschlag/100)+a.minuten/60*a.satz), faktor=1-a.rabatt/100;
 const liste=cent(basis*a.saison/100), netto=cent(liste*faktor), db=cent(netto-kosten), zielpreis=cent(kosten+a.ziel);
 const mindest=Math.ceil(zielpreis/faktor*100-1e-8)/100;
 const maxRabatt=liste>0?Math.max(0,Math.floor((1-zielpreis/liste)*10000+1e-8)/100):0;
 const menge=Math.floor(a.kapazitaet*a.auslastung/100);
 return {kosten,basis,liste,netto,brutto:cent(netto*(1+a.ust/100)),db,mindest,maxRabatt,zielErreicht:db>=a.ziel,menge,gesamtDB:cent(db*menge),umsatz:cent(netto*menge)};
}
export function angebotsszenario(s){
 const a=read(s,['angebote','angenommen','offen','db','aufwand']);
 if(!a||!['angebote','angenommen','offen'].every(k=>Number.isInteger(a[k]))||a.angenommen+a.offen>a.angebote)return null;
 const entschieden=a.angebote-a.offen;
 return {entschieden,quote:entschieden?100*a.angenommen/entschieden:null,ergebnis:cent(a.angenommen*a.db-a.angebote*a.aufwand)};
}
