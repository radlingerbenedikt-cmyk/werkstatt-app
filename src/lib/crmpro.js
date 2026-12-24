import { aufrunden } from './aufrunden.js'
import {kundenwert} from './kundenwert.js'
const n=(x)=>x===null||x===undefined||String(x).trim()===''?NaN:Number(x)
export function segments(rows,today,days=365){
 if(!Number.isInteger(days)||days<1||!Number.isFinite(Date.parse(today)))return null
 const a=kundenwert(rows,today,days)
 return {...a,liste:a.liste.map(g=>({...g,segment:g.inaktiv?'Rückgewinnung':g.auftraege>=2?'Wiederkehrend':'Weitere Rechnungskunden'}))}
}
export function servicePlan(x){
 const [minutes,rate,material,price,discount,count,fee]=['minutes','rate','material','price','discount','count','fee'].map(k=>n(x[k]))
 if(![minutes,rate,material,price,discount,count,fee].every(v=>Number.isFinite(v)&&v>=0&&v<=1e9)||discount>100||!Number.isInteger(count)||count<1)return null
 const cost=minutes/60*rate+material, net=price*(1-discount/100), contribution=net-cost
 return {cost,net,contribution,total:contribution*count-fee,breakEven:contribution>0?aufrunden(fee/contribution):null}
}
export function campaign(x){
 const [contacts,orders,margin,cost,reward]=['contacts','orders','margin','cost','reward'].map(k=>n(x[k]))
 if(![contacts,orders,margin,cost,reward].every(v=>Number.isFinite(v)&&v>=0&&v<=1e9)||!Number.isInteger(contacts)||!Number.isInteger(orders)||orders>contacts)return null
 const spend=cost+reward*orders, gain=orders*margin-spend
 return {conversion:contacts?orders/contacts*100:null,spend,gain,roi:spend?gain/spend*100:null,acquisition:orders?spend/orders:null,breakEven:margin>reward?aufrunden(cost/(margin-reward)):null}
}
export function subscription(x){
 const [fee,months,services,cost,setup]=['fee','months','services','cost','setup'].map(k=>n(x[k]))
 if(![fee,months,services,cost,setup].every(v=>Number.isFinite(v)&&v>=0&&v<=1e9)||!Number.isInteger(months)||months<1||!Number.isInteger(services))return null
 return {revenue:fee*months,cost:services*cost+setup,contribution:fee*months-services*cost-setup,minimumFee:(services*cost+setup)/months}
}
