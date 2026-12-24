import { useState } from 'react'
import { Link } from 'react-router-dom'
import { rpc } from '../supabase'
import { useFirma } from '../App'
import { Btn, Loading, useLoad } from '../ui'
import { datum, num, ausLokal, isoDatum } from '../lib/format'
import { plusTage } from '../lib/kalender'
import { kapazitaet, montag } from '../lib/kapazitaet'
import Unternehmer from './Unternehmer'
import { mitCache } from '../lib/offline'
const h=m=>m==null?'–':num(Math.round(m/60*100)/100)+' h'
export default function Kapazitaet(){
 const {firma}=useFirma(),[woche,setWoche]=useState(()=>montag(new Date()))
 const state=useLoad(()=>mitCache('kapazitaet:'+woche,async()=>({woche,werte:await rpc('kapazitaet_woche',{p_montag:woche})})),[woche])
 const k=state.data?.woche===woche?kapazitaet(state.data.werte,firma):null
 const wechseln=n=>setWoche(isoDatum(plusTage(new Date(ausLokal(woche+'T00:00')),n)))
 return <section><h2>Wochenkapazität</h2><div className="kapazitaet-nav"><Btn onClick={()=>wechseln(-7)}>Zurück</Btn><strong>{datum(woche)}</strong><Btn onClick={()=>wechseln(7)}>Weiter</Btn><Btn onClick={()=>setWoche(montag(new Date()))}>Heute</Btn></div><Loading state={state}/>{k&&<>
 {state.data._offlineStand&&<p className="hinweis">Offline – gespeicherter Stand</p>}
 <div className="leitstand-stats">{[['Verfügbar',h(k.soll)],['Verplant',h(k.plan)],['Freier Planpuffer',h(k.frei)],['Erfasst',h(k.ist)],['Abgerechnet',h(k.verkauft)],['Plan-Auslastung',k.auslastung==null?'–':num(Math.round(k.auslastung))+' %'],['Abgerechnet / erfasst',k.produktivitaet==null?'–':num(Math.round(k.produktivitaet))+' %']].map(([l,v])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{v}</strong></div>)}</div>
 {k.soll===null&&<p className="hinweis">Arbeitszeiten fehlen. <Link to="/einstellungen?b=planung">In den Einstellungen ergänzen.</Link></p>}
 {k.liste.map(d=><div className="halle-karte" key={d.tag}><h3>{datum(d.tag)} {d.geschlossen?'· Betriebsruhe / Feiertag':''}</h3><p>Verfügbar: {h(d.soll)} · Verplant: {h(d.plan)} · Puffer: {h(d.frei)}</p><p>Erfasst: {h(d.ist)} · Abgerechnet: {h(d.verkauft)}</p>{d.engpass&&<p className="hinweis">Geplante Zeit überschreitet Kapazität.</p>}</div>)}
 <Unternehmer firma={firma} k={k}/><p className="muted">Planzeiten werden addiert, auch bei parallelen Terminen. Puffer ist keine freie Terminbuchungszeit. Abgerechnete Stunden folgen dem Rechnungsdatum, erfasste Stunden dem Arbeitstag; der Quotient ist keine personenbezogene Leistungsbewertung.</p></>}</section>
}
