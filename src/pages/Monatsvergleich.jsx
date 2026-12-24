import { cockpitMonate } from '../lib/cockpitMonate'
import { useState } from 'react'
import { Btn, Loading, useLoad } from '../ui'
import { eur, isoDatum, num } from '../lib/format'
import { monatsvergleich } from '../lib/monatsvergleich'
export default function Monatsvergleich({firma}) {
 const heute=isoDatum(), [jahr,setJahr]=useState(()=>Number(heute.slice(0,4)))
 const state=useLoad(async()=>({jahr,werte:await cockpitMonate(jahr)}),[jahr])
 const liste=state.data?.jahr===jahr?monatsvergleich(state.data.werte,firma?.ziel_rohertrag_monat,jahr,heute):[]
 return <section><h2>Monatlicher Soll-Ist-Vergleich</h2><div className="kapazitaet-nav"><Btn disabled={jahr<=1900} onClick={()=>setJahr(jahr-1)}>Zurück</Btn><strong>{jahr}</strong><Btn disabled={jahr>=2200} onClick={()=>setJahr(jahr+1)}>Weiter</Btn><Btn onClick={state.reload}>Aktualisieren</Btn></div><Loading state={state}/>
 <p className="muted">Aktuelles Rohertragsziel für alle Monate; keine historischen Zielwerte. Laufende und zukünftige Monate werden nicht als Zielverfehlung bewertet. Fehlende Einkaufspreise verhindern den Soll-Ist-Vergleich.</p>
 {liste.map(m=><div className="halle-karte" key={m.monat}><h3>{new Intl.DateTimeFormat('de-DE',{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(jahr,m.monat-1,1)))} · {m.status}</h3><p>Umsatz netto: {eur(m.umsatz)} · Rohertrag: {eur(m.rohertrag)}</p><p>Rohertragsziel: {eur(m.soll)} · Abweichung: {eur(m.abweichung)}</p><p>Abgerechnet: {num(Number(m.verkaufte_minuten)/60)} h · Erfasst: {num(Number(m.ist_minuten)/60)} h</p>{Number(m.ohne_ek)>0&&<p className="hinweis">Einkaufspreise fehlen – Rohertrag möglicherweise zu hoch.</p>}</div>)}
 </section>
}
