import {useState} from 'react'
import {rpc} from '../supabase'
import {Btn,Loading,useLoad} from '../ui'
import {eur,num,isoDatum} from '../lib/format'
import {biZeitraum,biVeraenderung} from '../lib/businessintelligence'
const prozent=v=>v===null?'–':num(v)+' %'
export default function BusinessIntelligence({firma}){
 const heute=isoDatum(), aktuell=Number(heute.slice(0,4)), [jahr,setJahr]=useState(aktuell)
 const monate=jahr===aktuell?Number(heute.slice(5,7))-1:12
 const state=useLoad(async()=>({jahr,werte:await Promise.all([rpc('cockpit_monate',{p_jahr:jahr}),rpc('cockpit_monate',{p_jahr:jahr-1})])}),[jahr])
 const daten=!state.loading&&state.data?.jahr===jahr?state.data.werte:null
 const a=daten&&biZeitraum(daten[0],monate,firma?.ziel_rohertrag_monat), b=daten&&biZeitraum(daten[1],monate,null)
 return <section><h2>Business Intelligence · Jahresvergleich</h2><div className="kapazitaet-nav"><Btn disabled={jahr<=1901} onClick={()=>setJahr(jahr-1)}>Zurück</Btn><strong>{jahr}</strong><Btn disabled={jahr>=aktuell} onClick={()=>setJahr(jahr+1)}>Weiter</Btn><Btn onClick={state.reload}>Aktualisieren</Btn></div><Loading state={state}/><p className="muted">{monate} abgeschlossene Monate, jeweils Januar bis zum gleichen Monatsende im Vorjahr. Laufender Monat ausgeschlossen. Aktuelles Ziel gilt rückwirkend als Vergleichsmaßstab.</p>
 {a&&b?<><div className="leitstand-stats">{[['Nettoumsatz',eur(a.umsatz),prozent(biVeraenderung(a.umsatz,b.umsatz))],['Rohertrag',eur(a.roh),prozent(biVeraenderung(a.roh,b.roh))],['Rohertragsmarge',prozent(a.marge),null],['Abgerechnete Stunden',a.verkauft===null?'–':num(a.verkauft/60)+' h',null],['Erfasste Stunden',a.ist===null?'–':num(a.ist/60)+' h',null],['Abrechnungsquote',prozent(a.quote),null],['Rohertrag je erfasster Stunde',eur(a.rate),null],['Rohertragsziel erreicht',prozent(a.zielquote),null]].map(([l,v,d])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{v}</strong>{d!==null&&<small>Zum Vorjahr: {d}</small>}</div>)}</div>{(a.fehlend!==0||b.fehlend!==0)&&<p className="hinweis">Fehlende oder unbekannte Einkaufspreise: betroffene Rohertragskennzahlen nicht verfügbar.</p>}</>:!state.loading&&!state.error&&<p>Kein vollständiger Vergleichszeitraum verfügbar.</p>}
 <p className="muted">Rohertrag ist kein Gewinn. Abrechnungsquote ist keine Anwesenheitsauslastung; Rechnungs- und Arbeitsdatum können abweichen. Vorjahresänderung nur bei positiver Vergleichsbasis.</p></section>
}
