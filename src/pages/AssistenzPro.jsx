import {useState} from 'react'
import {Btn} from '../ui'
import {eur} from '../lib/format'
import {kalkulation,navigation,diagnoseCheck,nachfrage,kundenentwurf,analyse} from '../lib/assistenzpro'
export default function AssistenzPro({nav,u}){
 const [f,F]=useState({minuten:'60',satz:'120',material:'0',aufschlag:'30',puffer:'10'}),[text,T]=useState(''),[d,D]=useState({symptom:'',code:'',quelle:''}),[m,M]=useState(['','','']),[art,A]=useState('termin'),[entwurf,E]=useState('')
 let k=null,fehler='';try{k=kalkulation(f)}catch(e){fehler=e.message}
 const n=nachfrage(m), ziel=navigation(text)
 return <section className="halle-karte"><h2>Assistenz Pro · lokal</h2><p>Regelbasierte Hilfen, keine generative KI. Keine automatische Speicherung, Freigabe oder Nachricht.</p>
 {nav&&<details><summary>Textnavigation</summary><label>Befehl (z. B. öffne Kunden)<input value={text} onChange={e=>T(e.target.value)}/></label><Btn disabled={!ziel} onClick={()=>nav(ziel)}>Ansicht öffnen</Btn></details>}
 <details><summary>Angebot und Kostenszenario</summary>{Object.entries({minuten:'Arbeitsminuten',satz:'Stundensatz netto',material:'Material-EK netto',aufschlag:'Materialaufschlag %',puffer:'Szenariopuffer %'}).map(([id,l])=><label key={id}>{l}<input inputMode="decimal" value={f[id]} onChange={e=>F({...f,[id]:e.target.value})}/></label>)}{k?<p>Arbeit {eur(k.arbeit)} · Teile {eur(k.teile)} · Netto {eur(k.netto)} · Brutto (19 %) {eur(k.brutto)} · Szenario mit Puffer {eur(k.oberBrutto)}</p>:<p>{fehler}</p>}<p>Unverbindliche Rechnung; keine automatische Übernahme in Angebote.</p></details>
 <details><summary>Diagnosevorbereitung</summary>{Object.entries({symptom:'Beanstandung',code:'Fehlercode / Messdaten',quelle:'Prüfquelle'}).map(([id,l])=><label key={id}>{l}<input value={d[id]} onChange={e=>D({...d,[id]:e.target.value})}/></label>)}{diagnoseCheck(d).map(x=><p key={x}>{x}</p>)}<p>Keine Fehlerursachendiagnose oder Reparaturanweisung.</p></details>
 <details><summary>Kundennachricht entwerfen</summary><select value={art} onChange={e=>A(e.target.value)}><option value="termin">Termin</option><option value="abholung">Abholung</option><option value="freigabe">Zusatzarbeit</option></select><Btn onClick={()=>E(kundenentwurf(art))}>Entwurf erstellen</Btn><textarea value={entwurf} onChange={e=>E(e.target.value)}/><p>Vor Versand Sachverhalt prüfen und Text manuell übernehmen.</p></details>
 <details><summary>Nachfrage-Szenario</summary>{m.map((v,i)=><label key={i}>Aufträge Monat {i+1}<input inputMode="numeric" value={v} onChange={e=>M(old=>old.map((x,j)=>i===j?e.target.value:x))}/></label>)}{n?<p>Ø {n.mittel.toFixed(1)} Aufträge · beobachtete Spanne {n.minimum}–{n.maximum}. Keine saisonbereinigte Prognose.</p>:<p>Drei vollständige Monatswerte erforderlich.</p>}</details>
 {u&&<details><summary>Unternehmensanalyse</summary><p>{analyse(u)}</p><p>Vergleich der erfassten Rate mit dem kalkulatorischen Ziel, keine Gewinnprognose.</p></details>}</section>
}
