import {useState} from 'react'
import {rpc} from '../supabase'
import {Btn,Loading,useLoad} from '../ui'
import {eur,num,isoDatum} from '../lib/format'
import {monatsbericht} from '../lib/monatsbericht'
export default function Monatsbericht({firma,kosten}){
 const heute=isoDatum().slice(0,7), vorher=m=>{const [y,n]=m.split('-').map(Number);return n===1?`${y-1}-12`:`${y}-${String(n-1).padStart(2,'0')}`},[monat,M]=useState(()=>vorher(heute))
 const vor=vorher(monat),jahr=Number(monat.slice(0,4)),vj=Number(vor.slice(0,4))
 const state=useLoad(async()=>{const a=await rpc('cockpit_monate',{p_jahr:jahr});return {monat,a,b:jahr===vj?a:await rpc('cockpit_monate',{p_jahr:vj})}},[monat])
 const r=!state.loading&&!state.error&&state.data?.monat===monat?monatsbericht(state.data.a,state.data.b,Number(monat.slice(5)),Number(vor.slice(5)),firma?.ziel_rohertrag_monat,kosten):null
 const h=v=>v===null?'–':num(v)+' h'
 const zeilen=r?[['Nettoumsatz',eur(r.u)],['Umsatzänderung zum Vormonat',eur(r.umsatzDelta)],['Rohertrag',eur(r.roh)],['Rohertragsänderung zum Vormonat',eur(r.rohDelta)],['Abweichung vom aktuellen Rohertragsziel',eur(r.abweichung)],['Saldo nach kalkulatorischen Plankosten',eur(r.saldo)],['Verkaufte Stunden',h(r.v)],['Erfasste Auftragsstunden',h(r.i)],['Abrechnungsquote',r.quote===null?'–':num(r.quote)+' %']]:[]
 return <section><h2>Unternehmer-Monatsbericht</h2><label>Abgeschlossener Monat<input type="month" min="1901-01" max={vorher(heute)} value={monat} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value)&&e.target.value>='1901-01'&&e.target.value<heute)M(e.target.value)}}/></label><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/>{r?<><div className="leitstand-stats">{zeilen.map(([l,v])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{v}</strong></div>)}</div><h3>Management-Hinweise</h3>{r.hinweise.length?<ul>{r.hinweise.map(t=><li key={t}>{t}</li>)}</ul>:<p>Keine Auffälligkeiten nach den hinterlegten Regeln.</p>}<Btn onClick={async()=>{try{await navigator.clipboard.writeText([`Monatsbericht ${monat}`,...zeilen.map(x=>x.join(': ')),...r.hinweise,'Aktuelle Planwerte; kein steuerlicher Gewinn.'].join('\n'));alert('Bericht kopiert.')}catch{alert('Kopieren nicht verfügbar.')}}}>Bericht kopieren</Btn></>:!state.loading&&!state.error&&<p>Keine eindeutigen Monatsdaten verfügbar.</p>}<p className="muted">Aktuelle Planwerte gelten auch rückwirkend. Rechnungs- und Arbeitsdatum können abweichen. Kein steuerlicher Gewinn, keine Liquiditätsrechnung. Bericht wird bei Abruf berechnet, nicht archiviert oder automatisch versendet.</p></section>
}
