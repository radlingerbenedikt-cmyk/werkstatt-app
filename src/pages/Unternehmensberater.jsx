import {useState} from 'react'
import {rpc} from '../supabase'
import {Btn,Loading,useLoad} from '../ui'
import {eur,isoDatum} from '../lib/format'
import {monatsbericht} from '../lib/monatsbericht'
import {empfehlungen} from '../lib/unternehmensberater'
const vorher=m=>{const [y,n]=m.split('-').map(Number);return n===1?`${y-1}-12`:`${y}-${String(n-1).padStart(2,'0')}`}
export default function Unternehmensberater({firma,u}){
 const heute=isoDatum().slice(0,7),[monat,M]=useState(()=>vorher(heute)),vor=vorher(monat),jahr=Number(monat.slice(0,4)),vj=Number(vor.slice(0,4))
 const state=useLoad(async()=>{const a=await rpc('cockpit_monate',{p_jahr:jahr});return {monat,a,b:jahr===vj?a:await rpc('cockpit_monate',{p_jahr:vj})}},[monat])
 const r=!state.loading&&!state.error&&state.data?.monat===monat?monatsbericht(state.data.a,state.data.b,Number(monat.slice(5)),Number(vor.slice(5)),u.bedarf,u.kosten):null
 const liste=empfehlungen(r,{satz:Number(firma?.stundensatz_netto),stunden:u.monat})
 return <section><h2>Intelligenter Unternehmensberater</h2><label>Abgeschlossener Monat<input type="month" min="1901-01" max={vorher(heute)} value={monat} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value)&&e.target.value>='1901-01'&&e.target.value<heute)M(e.target.value)}}/></label><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/>{r?<>{liste.length?<ol>{liste.map(a=><li key={a.id}><strong>{['','Dringend','Prüfen','Planung'][a.prioritaet]}: {a.titel}</strong><p>{a.massnahme}</p>{a.potenzial!==null&&<p>Rechnerischer Betrag: {eur(a.potenzial)}</p>}</li>)}</ol>:<p>Keine Auffälligkeiten nach den hinterlegten Regeln; fehlende Kennzahlen können die Aussage begrenzen.</p>}</>:!state.loading&&!state.error&&<p>Keine eindeutigen Monatsdaten verfügbar.</p>}<p className="muted">Regelbasierte Hinweise, keine externe KI. Aktuelle Planwerte gelten rückwirkend. Beträge sind Szenarien und dürfen nicht addiert werden. Zeitdifferenzen sind nicht automatisch abrechenbar. Keine automatische Preisänderung.</p></section>
}
