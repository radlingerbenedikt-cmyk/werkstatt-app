const keys=['konto','reserve','ust','vorsteuer','gewinn','steuersatz','vorauszahlung','schuld','zins','rate','sondertilgung','monatsueberschuss']
export function finanzplanung(s){
 const v={}; for(const k of keys){if(s[k]==null||String(s[k]).trim()==='')return null; v[k]=Number(s[k]);if(!Number.isFinite(v[k])||Math.abs(v[k])>1e9||(!['konto','gewinn','monatsueberschuss'].includes(k)&&v[k]<0))return null}
 if(v.steuersatz>100||v.zins>100)return null
 const cents=n=>Math.round(n*100), euro=n=>n/100
 const ust=Math.max(0,cents(v.ust-v.vorsteuer)), ertrag=Math.max(0,cents(Math.max(0,v.gewinn)*v.steuersatz/100-v.vorauszahlung))
 const plan=(extra)=>{let rest=cents(v.schuld), zinsen=0, monate=0; const zahlung=cents(v.rate+extra);while(rest>0&&monate<600){const z=Math.round(rest*v.zins/1200);if(zahlung<=z)return {monate:null,zinsen:null,rest:euro(rest)};const tilgung=Math.min(rest,zahlung-z);rest-=tilgung;zinsen+=z;monate++}return {monate:rest?null:monate,zinsen:rest?null:euro(zinsen),rest:euro(rest)}}
 const basis=plan(0), sonder=plan(v.sondertilgung), ruecklagen=ust+ertrag+cents(v.reserve)
 const frei=cents(v.konto)-ruecklagen
 return {ust:euro(ust),ertrag:euro(ertrag),ruecklagen:euro(ruecklagen),frei:euro(frei),engpass:euro(Math.max(0,-frei)),monatlich:v.monatsueberschuss-(v.schuld>0?v.rate+v.sondertilgung:0),basis,sonder,zinsersparnis:basis.zinsen===null||sonder.zinsen===null?null:Math.round((basis.zinsen-sonder.zinsen)*100)/100}
}
