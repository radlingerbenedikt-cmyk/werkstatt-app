import {useState} from 'react'
import {supabase,q,rpc} from './supabase'
import {Card,Btn,useLoad,useAction} from './ui'
import {datumZeit} from './lib/format'
import {uebergabeBereit} from './lib/uebergabe'
export default function Uebergabe({auftrag}) {
 const [name,N]=useState(''), [checks,C]=useState({})
 const [run,busy]=useAction()
 const state=useLoad(()=>q(supabase.from('fahrzeuguebergabe').select('*').eq('auftrag_id',auftrag.id)),[auftrag.id])
 const record=state.data?.[0]
 return <Card title="Fahrzeugübergabe">
 {state.error ? <p>Übergabe konnte nicht geladen werden.</p> : state.loading ? <p>Lädt …</p> : record ? <p>Übergeben an {record.empfaenger} · {datumZeit(record.erstellt_am)}</p> : !['fertig','abgerechnet'].includes(auftrag.status) ? <p>Erst nach Reparaturabschluss verfügbar.</p> : <>
 <p>Interne Dokumentation der tatsächlich erfolgten Übergabe, keine digitale Kundenunterschrift.</p>
 <label>Empfänger <input value={name} maxLength={120} onChange={e=>N(e.target.value)}/></label>
 {Object.entries({arbeiten:'Ausgeführte Arbeiten erläutert',schluessel:'Schlüssel übergeben',bestaetigt:'Empfänger hat Übernahme bestätigt'}).map(([k,t])=><label key={k} style={{display:'block',margin:'10px 0'}}><input type="checkbox" checked={!!checks[k]} onChange={e=>C(old=>({...old,[k]:e.target.checked}))}/> {t}</label>)}
 <Btn disabled={busy||!uebergabeBereit(auftrag.status,name,checks)} onClick={()=>run(async()=>{await rpc('uebergabe_erfassen',{p_auftrag:auftrag.id,p_empfaenger:name.trim(),p_arbeiten:checks.arbeiten,p_schluessel:checks.schluessel,p_bestaetigt:checks.bestaetigt});state.reload()},'Übergabe dokumentiert')}>Übergabe endgültig dokumentieren</Btn></>}
 </Card>
}
