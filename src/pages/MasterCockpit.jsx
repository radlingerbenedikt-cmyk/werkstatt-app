import {useState} from 'react'
import {Link} from 'react-router-dom'
import {rpc} from '../supabase'
import {Btn,Loading,Table,useLoad} from '../ui'
import {isoDatum,eur} from '../lib/format'
import {monatsbericht} from '../lib/monatsbericht'
import {masterCockpit,briefing} from '../lib/mastercockpit'
const prev=m=>{const [y,n]=m.split('-').map(Number);return n===1?`${y-1}-12`:`${y}-${String(n-1).padStart(2,'0')}`}
export default function MasterCockpit({u}){
 const day=isoDatum(),month=prev(day.slice(0,7)),before=prev(month),year=Number(month.slice(0,4)),by=Number(before.slice(0,4))
 const state=useLoad(async()=>{const a=await rpc('cockpit_monate',{p_jahr:year});return {month,a,b:by===year?a:await rpc('cockpit_monate',{p_jahr:by})}},[month])
 const r=!state.loading&&!state.error&&state.data?.month===month?monatsbericht(state.data.a,state.data.b,Number(month.slice(5)),Number(before.slice(5)),u.bedarf,u.kosten):null
 const model=masterCockpit(u,r),[show,S]=useState(false)
 return <section><h2>Workshop OS Master Cockpit</h2><p>Briefing vom {day} · abgeschlossener Monat {month} · Wochenwerte aus der ausgewählten Leitstand-Woche.</p><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/><p><strong>Zielindex: {model.score===null?'Nicht verfügbar':model.score+' / 100'}</strong> · {model.coverage} von {model.checks.length} Kennzahlen auswertbar.</p><Table rows={model.checks} cols={[{key:'label',label:'Kennzahl'},{key:'actual',label:'Ist',align:'r',render:c=>eur(c.actual)},{key:'target',label:'Ziel',align:'r',render:c=>eur(c.target)},{key:'ratio',label:'Erfüllung',align:'r',render:c=>c.ratio===null?'–':Math.round(c.ratio*100)+' %'}]}/><h3>Priorisierte Maßnahmen</h3>{model.actions.length?<ol>{model.actions.map(a=><li key={a.id}><strong>P{a.prioritaet} · {a.titel}</strong><p>{a.quelle}: {a.massnahme}</p></li>)}</ol>:<p>Keine Auffälligkeit nach diesen Regeln.</p>}<p><Link to="/einstellungen?b=planung">Planwerte prüfen</Link></p><Btn onClick={()=>S(v=>!v)}>{show?'Briefing ausblenden':'Briefing anzeigen'}</Btn>{show&&<textarea readOnly rows={12} value={briefing(model,month,day)}/>}<p className="muted">Gleichgewichteter, bei 100 % gedeckelter Zielindex; Kostendeckung und Rohertragsziel sind korreliert. Kein Bonitäts- oder Gesundheitsrating. Aktuelle Planwerte gelten rückwirkend. Keine Hintergrundüberwachung, keine automatischen Aktionen.</p></section>
}
