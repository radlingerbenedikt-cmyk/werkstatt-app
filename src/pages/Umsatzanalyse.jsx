import {useState} from 'react'
import {rpc} from '../supabase'
import {Btn,Loading,useLoad} from '../ui'
import {eur,num,isoDatum} from '../lib/format'
import {umsatzanalyse} from '../lib/umsatzanalyse'
export default function Umsatzanalyse({firma}){
 const heute=isoDatum().slice(0,7),[monat,M]=useState(heute),[kosten,K]=useState({})
 const state=useLoad(async()=>({monat,d:await rpc('bi_umsatz_monat',{p_jahr:Number(monat.slice(0,4)),p_monat:Number(monat.slice(5,7))})}),[monat])
 const d=!state.loading&&state.data?.monat===monat?state.data.d:null
 const fix=kosten[monat]?.fix??firma?.plan_fixkosten_monat??'',weitere=kosten[monat]?.weitere??''
 const set=(key,v)=>K(old=>({...old,[monat]:{...old[monat],[key]:v}}))
 const a=umsatzanalyse(d,fix,weitere)
 return <section><h2>Umsatz und kalkulatorischer Überschuss</h2><label>Monat <input type="month" min="1900-01" max={heute} value={monat} onChange={e=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)&&e.target.value>= '1900-01'&&e.target.value<=heute)M(e.target.value)}}/></label><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/>
 <label>Fixkosten (Planwert, änderbar) <input type="number" min="0" step="0.01" value={fix} onChange={e=>set('fix',e.target.value)}/></label><label>Weitere Kosten inkl. ggf. Unternehmerlohn (0 ausdrücklich eingeben) <input type="number" min="0" step="0.01" value={weitere} onChange={e=>set('weitere',e.target.value)}/></label>
 {d&&a&&<><div className="leitstand-stats">{[['Nettoumsatz',d.umsatz],['Arbeitsumsatz',d.arbeit],['Teile / Öl / Reifen',d.teile],['Sonstige Erlöse',d.sonstige],['Erfasster Materialeinsatz',d.material],['Rohertrag',a.roh],['Kalkulatorischer Überschuss',a.ueberschuss]].map(([l,v])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{eur(v)}</strong></div>)}<div className="halle-karte">Überschussmarge <strong>{a.marge===null?'–':num(a.marge)+' %'}</strong></div></div>{Number(d.fehlend)>0&&<p className="hinweis">{d.fehlend} Nicht-Arbeitspositionen ohne Einkaufspreis; Rohertrag und Überschuss nicht verfügbar.</p>}{a.differenz!==0&&<p className="hinweis">Rechnungssummen und Positionssummen stimmen nicht überein oder fehlen.</p>}</>}
 <p className="muted">Festgeschriebene Rechnungen und Stornos nach Rechnungsdatum. Zuordnung anhand aktueller Artikelkategorie und Einheit; nicht zugeordnete Erlöse sind sonstige Erlöse. Kosten sind manuelle Szenariowerte, nicht gespeichert. Kein steuerlicher Gewinn, keine Liquiditätsrechnung. Laufender Monat ist unvollständig; Fixkosten werden nicht anteilig gekürzt.</p></section>
}
