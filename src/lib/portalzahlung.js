export function ibanGueltig(value) {
 const s=String(value??'').replace(/\s/g,'').toUpperCase()
 if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s) || (s.startsWith('DE') && !/^DE\d{20}$/.test(s))) return false
 let rest=0
 for(const c of s.slice(4)+s.slice(0,4)) for(const d of (/\d/.test(c)?c:String(c.charCodeAt(0)-55))) rest=(rest*10+Number(d))%97
 return rest===1
}
export function zahlungsdaten(r) {
 const betrag=Number(r?.offen), name=String(r?.name??'').trim(), zweck=String(r?.rechnungsnr??'').trim()
 if(!Number.isFinite(betrag)||betrag<0.01||betrag>999999999.99||!name||!zweck||!ibanGueltig(r?.iban)) return null
 return {name,iban:String(r.iban).replace(/\s/g,'').toUpperCase(),bic:r.bic,betrag:Math.round(betrag*100)/100,zweck}
}
export function offeneSumme(rows) {
 return (Array.isArray(rows)?rows:[]).reduce((s,r)=>{const n=Number(r.offen);return s+(Number.isFinite(n)&&n>0?Math.round(n*100):0)},0)/100
}
