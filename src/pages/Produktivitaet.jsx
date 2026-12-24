import { cockpitMonate } from '../lib/cockpitMonate'
import {useState} from 'react'
import {rpc} from '../supabase'
import {Btn,Loading,useLoad} from '../ui'
import {eur,num,isoDatum} from '../lib/format'
import {produktivitaet} from '../lib/produktivitaet'
export default function Produktivitaet({firma}){
 const heute=isoDatum().slice(0,7),[monat,M]=useState(heute),[stunden,H]=useState({}),[satz,S]=useState(null)
 const state=useLoad(async()=>{const j=Number(monat.slice(0,4)),m=Number(monat.slice(5,7));const [rows,u]=await Promise.all([cockpitMonate(j),rpc('bi_umsatz_monat',{p_jahr:j,p_monat:m})]);return {monat,z:rows.find(r=>Number(r.monat)===m),u}},[monat])
 const d=!state.loading&&!state.error&&state.data?.monat===monat?state.data:null
 const rate=satz??firma?.stundensatz_netto??'',a=produktivitaet(d?.z,d?.u?.arbeit,stunden[monat],rate)
 const h=v=>v===null?'–':num(v)+' h',pct=v=>v===null?'–':num(v)+' %'
 return <section><h2>Produktivität · Monatsanalyse</h2><label>Monat <input type="month" min="1900-01" max={heute} value={monat} onChange={e=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)&&e.target.value>='1900-01'&&e.target.value<=heute)M(e.target.value)}}/></label><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/>
 <label>Tatsächliche Anwesenheitsstunden aller Mitarbeiter (manuell) <input type="number" min="0" step="0.25" value={stunden[monat]??''} onChange={e=>H(old=>({...old,[monat]:e.target.value}))}/></label><label>Netto-Stundensatz für Potenzialrechnung <input type="number" min="0" step="0.01" value={rate} onChange={e=>S(e.target.value)}/></label>
 {d&&<><div className="leitstand-stats">{[['Anwesenheit',h(a.anwesenheit)],['Erfasste Auftragszeit',h(a.produktiv)],['Verkaufte Stunden',h(a.verkauft)],['Erfassungsquote',pct(a.auslastung)],['Verkaufsquote',pct(a.verkaufsquote)],['Abrechnung / Auftragszeit',pct(a.effizienz)],['Arbeitsumsatz / Auftragsstunde',eur(a.effektiv)],['Arbeitsumsatz / Anwesenheitsstunde',eur(a.jeAnwesenheit)],['Nicht als Auftrag erfasste Zeit',h(a.frei)],['Theoretisches Umsatzpotenzial',eur(a.potenzial)]].map(([l,v])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{v}</strong></div>)}</div>{a.anwesenheit!==null&&a.produktiv!==null&&!a.plausibel&&<p className="hinweis">Auftragszeit übersteigt Anwesenheit. Eingaben und mögliche parallele Zeiterfassung prüfen.</p>}</>}
 <p className="muted">Anwesenheit und Satz sind temporäre Eingaben. Auftragszeit umfasst abgeschlossene Zeitbuchungen, nicht zwingend produktive Arbeit. Rechnungs- und Arbeitsdatum können abweichen; Stornos können negative Verkaufswerte ergeben, die hier nicht ausgewertet werden. Nicht erfasste Zeit ist nicht automatisch freie Kapazität. Potenzial ist ein theoretisches Szenario, kein entgangener Umsatznachweis. Laufender Monat ist unvollständig.</p></section>
}
