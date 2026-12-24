import {useState} from 'react'
import {reviewQueue,reviewSummary,reviewKey,reviewReport} from '../lib/automationrun'
import {Btn} from '../ui'
import KurzListe from '../KurzListe'
import {WORKFLOW,workflowPlan,workflowFilter} from '../lib/workflow'
export default function Workflow({daten,nav}){
 const [arten,setArten]=useState(Object.keys(WORKFLOW)),[filter,setFilter]=useState('alle')
 const [reviewed,setReviewed]=useState([]),[onlyOpen,setOnlyOpen]=useState(false)
 const plan=workflowPlan(daten), queue=reviewQueue(plan.items,plan.items.filter(a=>reviewed.includes(reviewKey(a))).map(a=>a.id)), summary=reviewSummary(queue), items=workflowFilter(queue,arten).filter(a=>(filter==='alle'||a.art===filter)&&(!onlyOpen||!a.reviewed))
 const exportRun=()=>{const url=URL.createObjectURL(new Blob([reviewReport(queue,daten.stand,plan.unknown)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='workflow-prueflauf.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 return <section className="halle-karte"><h2>Workflow-Cockpit</h2><p>Prüflauf zum geladenen Stand. Keine Nachrichten, Buchungen oder Hintergrundaktionen. Auswahl gilt nur für diese Ansicht.</p>
 <details><summary>Prüfbereiche auswählen</summary>{Object.entries(WORKFLOW).map(([k,v])=><label key={k}><input type="checkbox" checked={arten.includes(k)} onChange={e=>setArten(old=>e.target.checked?[...old,k]:old.filter(x=>x!==k))}/>{v}</label>)}</details>
 <p>{summary.open} ungeprüft · {summary.urgent} dringend offen</p><label><input type="checkbox" checked={onlyOpen} onChange={e=>setOnlyOpen(e.target.checked)}/>Nur ungeprüfte Hinweise</label><Btn onClick={exportRun}>Prüflauf exportieren</Btn><p>Prüfmarkierungen gelten nur für diese Sitzung und diesen Hinweistext.</p><p>{plan.items.length} Hinweise · {plan.items.filter(a=>a.prioritaet===1).length} dringend · {items.length} in dieser Auswahl</p>
 {plan.unknown.map(k=><p className="hinweis" key={k}>Nicht vollständig prüfbar: {k}</p>)}
 <p className="muted">Gelesen werden bis zu 1.000 offene Aufträge und alle offenen Posten, fälligen HU-Termine und Wartungsziele. Vor Kontaktaufnahme prüfen.</p>
 <label>Bereich<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="alle">Alle</option>{Object.entries(WORKFLOW).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
 {!items.length&&<p>Keine Hinweise in dieser Auswahl.</p>}<KurzListe key={filter} liste={items} erste={8} name="Hinweise">{a=><article key={a.id}><strong>P{a.prioritaet} · {WORKFLOW[a.art]} · {a.titel}</strong><p>{a.text}</p><Btn onClick={()=>nav(a.ziel)}>Prüfen</Btn><Btn onClick={()=>setReviewed(old=>a.reviewed?old.filter(k=>k!==reviewKey(a)):[...old,reviewKey(a)])}>{a.reviewed?"Prüfmarkierung entfernen":"Als geprüft markieren"}</Btn></article>}</KurzListe></section>
}
