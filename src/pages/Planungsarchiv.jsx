import {useState} from 'react'
import {supabase,q,rpc} from '../supabase'
import {useLoad,useAction} from '../ui'
import {restorePlan,searchPlans} from '../lib/planrestore'
import {planPayload} from '../lib/planungsarchiv'
export function PlanSpeichern({art,daten}){
 const [titel,set]=useState('');const [run,busy]=useAction();
 return <div className="form"><label>Szenarioname<input maxLength={120} value={titel} onChange={e=>set(e.target.value)}/></label><button type="button" disabled={busy||!titel.trim()} onClick={()=>run(async()=>{await rpc('planung_speichern',planPayload(art,titel,daten));set('')},'Planungsstand gespeichert')}>Planungsstand speichern</button></div>
}
export function PlanLaden({art,onRestore}){
 const [id,setId]=useState(''),[error,setError]=useState('');
 const l=useLoad(()=>q(supabase.from('planungsarchiv').select('id,titel,daten,erstellt_am').eq('art',art).order('erstellt_am',{ascending:false}).limit(100)),[art]);
 return <div className="form"><label>Gespeicherten Stand auswählen<select value={id} onChange={e=>{setId(e.target.value);setError('')}}><option value="">Bitte auswählen</option>{l.data?.map(r=><option key={r.id} value={r.id}>{r.titel} · {new Date(r.erstellt_am).toLocaleString('de-DE',{timeZone:'Europe/Berlin'})}</option>)}</select></label><button type="button" onClick={l.reload} disabled={l.loading}>Liste aktualisieren</button><button type="button" disabled={!id||l.loading||!!l.error} onClick={()=>{try{const row=l.data?.find(r=>r.id===id);const data=restorePlan(art,row?.daten);if(window.confirm('Aktuelle Formulareingaben durch diesen Planungsstand ersetzen?')){onRestore(data);setError('')}}catch(e){setError(e.message)}}}>In Formular übernehmen</button>{(error||l.error)&&<p role="alert">{error||l.error.message}</p>}<p className="muted">Nur Formulareingaben werden ersetzt. Archiv bleibt unverändert.</p></div>
}
export default function Planungsarchiv(){
 const [query,setQuery]=useState('');
 const l=useLoad(()=>q(supabase.from('planungsarchiv').select('*').order('erstellt_am',{ascending:false}).limit(100)),[])
 return <section><h2>Planungsarchiv</h2><p className="muted">Unveränderliche betriebliche Momentaufnahmen. Keine Buchungen. Neueste 100 Einträge; nach Speicherung aktualisieren.</p><label>Archiv durchsuchen<input value={query} onChange={e=>setQuery(e.target.value)}/></label><button type="button" onClick={l.reload} disabled={l.loading}>Aktualisieren</button>{l.error?<p role="alert">{l.error.message}</p>:l.loading?<p>Lädt …</p>:searchPlans(l.data||[],query).map(r=><details key={r.id}><summary>{r.titel} · {r.art} · {new Date(r.erstellt_am).toLocaleString('de-DE',{timeZone:'Europe/Berlin'})}</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(r.daten,null,2)}</pre></details>)}</section>
}
