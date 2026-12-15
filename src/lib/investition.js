export function investition(s){
 const keys=['anschaffung','einrichtung','umsatz','variabel','fix','laufzeit','restwert'];
 if(keys.some(k=>s[k]==null||String(s[k]).trim()===''||!Number.isFinite(Number(s[k]))||Number(s[k])<0))return null;
 const [anschaffung,einrichtung,umsatz,variabel,fix,laufzeit,restwert]=keys.map(k=>Number(s[k]));
 if(!Number.isInteger(laufzeit)||laufzeit<1||laufzeit>600||anschaffung+einrichtung<=0)return null;
 const kapital=anschaffung+einrichtung, monat=umsatz-variabel-fix;
 const amortisation=monat>0?kapital/monat:null;
 const rueckfluss=monat*laufzeit+restwert, saldo=rueckfluss-kapital;
 const result={kapital,monat,amortisation,rueckfluss,saldo,rendite:saldo/kapital*100,mindestumsatz:variabel+fix+Math.max(0,kapital-restwert)/laufzeit};
 return Object.values(result).every(v=>v===null||Number.isFinite(v))?result:null;
}
