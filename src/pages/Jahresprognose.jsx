import { cockpitMonate } from '../lib/cockpitMonate'
import {useState} from 'react'
import {Btn,Loading,useLoad} from '../ui'
import {eur,num,isoDatum} from '../lib/format'
import {jahresprognose} from '../lib/jahresprognose'
export default function Jahresprognose({firma}){
 const heute=isoDatum(), jahr=Number(heute.slice(0,4)), monate=Number(heute.slice(5,7))-1
 const [f,setF]=useState(['80','100','120']), [kosten,setKosten]=useState(String(firma?.plan_fixkosten_monat??''))
 const state=useLoad(async()=>({jahr,rows:await cockpitMonate(jahr)}),[jahr])
 const p=!state.loading&&!state.error&&state.data?.jahr===jahr?jahresprognose(state.data.rows,monate,f,kosten,firma?.ziel_rohertrag_monat):null
 return <section><h2>Jahresprognose {jahr}</h2><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/><p className="muted">{monate} abgeschlossene Monate. Restjahr auf Basis des bisherigen Monatsmittels; laufender Monat vollständig prognostiziert.</p><div className="form">{['Worst Case','Realistic Case','Best Case'].map((l,i)=><label key={l}>{l} (% des bisherigen Monatsmittels)<input type="number" min="0" max="300" value={f[i]} onChange={e=>setF(old=>old.map((v,j)=>j===i?e.target.value:v))}/></label>)}<label>Monatliche Gesamtkosten ohne Material (€)<input type="number" min="0" value={kosten} onChange={e=>setKosten(e.target.value)}/></label></div>
 {p?<><p>Ist-Umsatz: {eur(p.ist.umsatz)} · Ist-Rohertrag: {eur(p.ist.roh)}</p>{p.szenarien.map((s,i)=><div className="halle-karte" key={i}><h3>{['Worst Case','Realistic Case','Best Case'][i]}</h3><p>Jahresumsatz: {eur(s.umsatz)} · Rohertrag: {eur(s.roh)}</p><p>Kalkulatorischer Überschuss: {eur(s.ueberschuss)} · Rohertragsziel: {s.zielquote===null?'–':num(s.zielquote)+' %'}</p></div>)}</>:!state.loading&&!state.error&&<p className="hinweis">Mindestens ein vollständiger Monat und gültige, aufsteigende Szenariofaktoren erforderlich.</p>}
 <p className="muted">Keine automatische Saisonkorrektur. Kosten sind eine manuelle Annahme für das ganze Jahr, vorgeschlagen werden nur Fixkosten. Unternehmerlohn und weitere Kosten ggf. ergänzen. Fehlende Einkaufspreise unterdrücken Rohertrag und Überschuss. Keine Steuer- oder Liquiditätsprognose. Eingaben werden nicht gespeichert.</p></section>
}
