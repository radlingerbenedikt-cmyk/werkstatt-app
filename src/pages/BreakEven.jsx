import {useState} from 'react'
import {rpc} from '../supabase'
import {Btn,Loading,useLoad} from '../ui'
import {eur,num,isoDatum} from '../lib/format'
import {breakeven} from '../lib/breakeven'
import {ZahlEin} from '../ZahlEin'
export default function BreakEven({firma}){
 const monat=isoDatum().slice(0,7),[fix,F]=useState(String(firma?.plan_fixkosten_monat??'')),[lohn,L]=useState(''),[rate,R]=useState(String(firma?.stundensatz_netto??'')),[tage,T]=useState('')
 const state=useLoad(async()=>({monat,d:await rpc('bi_umsatz_monat',{p_jahr:Number(monat.slice(0,4)),p_monat:Number(monat.slice(5,7))})}),[monat])
 const a=!state.loading&&!state.error&&state.data?.monat===monat?breakeven(state.data.d,fix,lohn,rate,tage):null
 return <section><h2>Kostendeckung · {monat}</h2><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/><div className="form">{[['Monatliche Betriebskosten ohne Material',fix,F],['Zusätzlicher Unternehmerlohn / Zielüberschuss (0 ausdrücklich eingeben)',lohn,L],['Zusätzlicher Netto-Arbeitsumsatz je verkaufter Stunde',rate,R],['Verbleibende Arbeitstage',tage,T]].map(([label,v,set])=><label key={label}>{label}<ZahlEin value={v} onChange={e=>set(e.target.value)}/></label>)}</div>
 {a?<><div className="leitstand-stats">{[['Ist-Rohertrag',eur(a.roh)],['Kostendeckungsziel',eur(a.fix)],['Ziel inkl. Unternehmerlohn',eur(a.ziel)],['Fehlender Rohertrag bis Kostendeckung',eur(a.rest)],['Fehlender Rohertrag bis Gesamtziel',eur(a.zielrest)],['Zusätzliche verkaufte Stunden bis Kostendeckung',a.stunden===null?'–':num(a.stunden)+' h'],['Zusätzliche Stunden bis Gesamtziel',a.zielstunden===null?'–':num(a.zielstunden)+' h'],['Saldo zur Kostendeckung',eur(a.reserve)],['Restziel pro verbleibendem Arbeitstag',eur(a.tag)]].map(([l,v])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{v}</strong></div>)}</div><p>{a.rest===0?'Rechnerische Kostendeckung erreicht.':'Rechnerische Kostendeckung noch nicht erreicht.'}</p></>:!state.loading&&!state.error&&<p className="hinweis">Vollständige Rechnungs- und Einkaufspreisdaten sowie gültige Betriebskosten erforderlich.</p>}
 <p className="muted">Laufender Monat nach Rechnungsdatum, einschließlich Stornos. Zusätzliche Stunden unterstellen reinen Arbeitsumsatz ohne zusätzliche variable Kosten. Kein Zahlungseingangsnachweis. Kosten und Restarbeitstage sind manuelle, nicht gespeicherte Annahmen. Kein historischer Zeitpunkt der Kostendeckung.</p></section>
}
