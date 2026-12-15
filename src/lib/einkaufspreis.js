const valid = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) && Number(v)>=0
export function preisAuswirkung(alt, neu, vkAlt, vkNeu, aufschlag=0) {
 if (![alt,neu,aufschlag].every(valid) || (vkAlt!=null&&!valid(vkAlt)) || (vkNeu!=null&&!valid(vkNeu))) return null
 const a=Number(alt), n=Number(neu), faktor=1+Number(aufschlag)/100
 const v=vkAlt==null?a*faktor:Number(vkAlt), w=vkNeu==null?(vkAlt==null?n*faktor:v):Number(vkNeu)
 return { prozent:a>0?(n-a)/a*100:null, differenz:n-a, margeAlt:v-a, margeNeu:w-n, margenverlust:(v-a)-(w-n), vorschlag:Math.ceil(Math.max(0,n+v-a)*100-1e-8)/100 }
}
