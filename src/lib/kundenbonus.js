export function bonusEingabe(punkte, grund, saldo) {
 const n=Number(punkte), s=Number(saldo), g=String(grund??'').trim()
 return Number.isSafeInteger(n)&&n!==0&&Math.abs(n)<=100000&&Number.isSafeInteger(s)&&s>=0&&s+n>=0&&g.length>=1&&g.length<=200 ? {punkte:n,grund:g}:null
}
