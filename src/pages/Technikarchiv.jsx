import {wissenssuche} from '../lib/assistenzpro'
import {useState} from 'react'
import {q,rpc,supabase} from '../supabase'
import {Btn,Card,Loading,useLoad,useAction} from '../ui'
import {module,technikEintrag,technikQualitaet} from '../lib/technikarchiv'
const leer=art=>({art,titel:'',inhalt:'',quelle:'',minuten:''})
export default function Technikarchiv({fahrzeuge}){
 const [id,setId]=useState(''),[f,setF]=useState(()=>leer(module[0][0])),[suche,setSuche]=useState(''),[run,busy]=useAction()
 const state=useLoad(()=>id?q(supabase.from('technikarchiv').select('*').eq('fahrzeug_id',id).order('erstellt_am',{ascending:false}).order('id',{ascending:false}).limit(200)):Promise.resolve([]),[id])
 const rows=(state.data||[]).filter(r=>r.fahrzeug_id===id), m=module.find(a=>a[0]===f.art)
 const aktuell=(suche.trim()?wissenssuche(technikQualitaet(rows),suche):technikQualitaet(rows)).filter(r=>r.art===f.art)
 return <Card title="Technisches Archiv"><p>Nur dokumentierte Angaben erfassen. Vor Anwendung Originalquelle, Fahrzeugvariante und Aktualität prüfen. Keine automatische Herstellerfreigabe.</p>
 <label>Fahrzeug<select value={id} onChange={e=>{setId(e.target.value);setF(leer(f.art))}}><option value="">Fahrzeug auswählen</option>{fahrzeuge.map(a=><option key={a.id} value={a.id}>{[a.kennzeichen,a.marke,a.modell].filter(Boolean).join(' · ')}</option>)}</select></label>
 {fahrzeuge.some(a=>a.id===id)&&<><label>Fachbereich<select value={f.art} onChange={e=>setF(leer(e.target.value))}>{module.map(a=><option key={a[0]} value={a[0]}>{a[1]}</option>)}</select></label>
 <form onSubmit={e=>{e.preventDefault();run(async()=>{await rpc('technikarchiv_erfassen',{p_fahrzeug:id,...technikEintrag(f)});state.reload()},'Technischer Eintrag gespeichert')}}>
 <label>{m[2]}<input required maxLength={150} value={f.titel} onChange={e=>setF({...f,titel:e.target.value})}/></label>
 <label>{m[3]}<textarea required maxLength={5000} value={f.inhalt} onChange={e=>setF({...f,inhalt:e.target.value})}/></label>
 {f.art==='arbeitszeit'&&<label>Arbeitszeit in Minuten (optional)<input inputMode="numeric" value={f.minuten} onChange={e=>setF({...f,minuten:e.target.value})}/></label>}
 <label>Quelle / Dokumentstand<input required maxLength={500} value={f.quelle} onChange={e=>setF({...f,quelle:e.target.value})}/></label><Btn disabled={busy}>Eintrag speichern</Btn></form>
 <Loading state={state}/><label>Archiv durchsuchen<input value={suche} onChange={e=>setSuche(e.target.value)}/></label><p>Aktuelle Einträge aus den letzten 200 Datensätzen: {aktuell.length}</p>
 {aktuell.map(r=><article key={r.id}><strong>{r.titel}</strong><p style={{whiteSpace:'pre-wrap'}}>{r.inhalt}</p>{r.minuten!=null&&<p>{r.minuten} min</p>}<p>Quelle: {r.quelle}</p><p>{r.pruefstatus}</p></article>)}
 <details><summary>Historie dieses Fachbereichs</summary>{rows.filter(r=>r.art===f.art).map(r=><article key={r.id}><strong>{r.titel}</strong><p>{r.inhalt} · {r.minuten??'–'} min · {r.quelle} · {r.erstellt_am}</p></article>)}</details></>}
 </Card>
}
