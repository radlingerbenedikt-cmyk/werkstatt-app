export function preisstrategie(s){
 const keys=['stunden','auslastung','fix','lohn','ziel','teile','satz','rabatt','ust'];
 if(keys.some(k=>s[k]==null||String(s[k]).trim()===''||!Number.isFinite(Number(s[k]))||Number(s[k])<0))return null;
 const [stunden,auslastung,fix,lohn,ziel,teile,satz,rabatt,ust]=keys.map(k=>Number(s[k]));
 if(stunden<=0||auslastung<=0||auslastung>100||rabatt>=100||ust>100)return null;
 const verkauft=stunden*auslastung/100, faktor=1-rabatt/100, kosten=fix+lohn*stunden;
 const mindest=Math.max(0,kosten-teile)/verkauft/faktor, zielsatz=Math.max(0,kosten+ziel-teile)/verkauft/faktor;
 const ergebnis=verkauft*satz*faktor+teile-kosten;
 const bedarf=satz*faktor>0?Math.max(0,kosten+ziel-teile)/(satz*faktor):null;
 const result={verkauft,kosten,mindest,zielsatz,brutto:zielsatz*(1+ust/100),ergebnis,abweichung:ergebnis-ziel,bedarf,bedarfQuote:bedarf===null?null:bedarf/stunden*100};
 return Object.values(result).every(v=>v===null||Number.isFinite(v))?result:null;
}
