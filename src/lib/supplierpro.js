const n=v=>v===''||v==null?NaN:Number(v)
const money=v=>Math.round((v+Number.EPSILON)*100)/100
export function supplierQuote(input){
 const [qty,price,discount,shipping,skonto,bonus,days,returns,returnCost]=['qty','price','discount','shipping','skonto','bonus','days','returns','returnCost'].map(k=>n(input[k]))
 if(![qty,price,discount,shipping,skonto,bonus,days,returns,returnCost].every(v=>Number.isFinite(v)&&v>=0)||!Number.isInteger(qty)||qty<1||discount>100||skonto>100||bonus>100||returns>100)return null
 const goods=money(qty*price*(1-discount/100)), invoice=money(goods+shipping), cash=money(goods*(1-skonto/100)+shipping), expectedBonus=money(goods*bonus/100), risk=money(qty*returns/100*returnCost), effective=money(cash-expectedBonus+risk)
 if(![goods,invoice,cash,expectedBonus,risk,effective].every(Number.isFinite))return null
 return {goods,invoice,cash,expectedBonus,risk,effective,unit:money(effective/qty),days,qty}
}
export function compareSuppliers(inputs){const rows=inputs.map((x,i)=>({i,quote:supplierQuote(x)}));if(rows.some(x=>!x.quote)||new Set(rows.map(x=>x.quote.qty)).size!==1)return null;return rows.sort((a,b)=>a.quote.effective-b.quote.effective||a.quote.days-b.quote.days||a.i-b.i)}
export function concentration(values){const a=values.map(n);if(!a.length||a.some(v=>!Number.isFinite(v)||v<0))return null;const total=a.reduce((s,v)=>s+v,0);if(!Number.isFinite(total)||total<=0)return null;const shares=a.map(v=>v/total);return {total,largest:Math.max(...shares)*100,hhi:shares.reduce((s,v)=>s+v*v,0)*10000}}
export function deliveryStats(values){const a=values.map(n);if(!a.length||a.some(v=>!Number.isFinite(v)||v<0))return null;return {count:a.length,average:a.reduce((s,v)=>s+v,0)/a.length,max:Math.max(...a)}}
