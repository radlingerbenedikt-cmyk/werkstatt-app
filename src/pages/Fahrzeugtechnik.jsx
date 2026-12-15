import {useState} from 'react'
import {q,rpc,supabase} from '../supabase'
import {Btn,Card,Loading,useLoad,useAction} from '../ui'
import {MERKMALE,technikEingabe} from '../lib/fahrzeugtechnik'
export default function Fahrzeugtechnik({fahrzeuge}){
 const [id,setId]=useState('')
 const [merkmal,setMerkmal]=useState('motor')
 const [wert,setWert]=useState(''),[quelle,setQuelle]=useState('')
 const [run,busy]=useAction()
 const state=useLoad(()=>id?q(supabase.from('fahrzeugtechnik').select('*').eq('fahrzeug_id',id).order('erstellt_am',{ascending:false}).limit(100)):Promise.resolve([]),[id])
 return <Card title="Technische Fahrzeugakte"><p className="muted">Manuell erfasste, nicht automatisch verifizierte Angaben. Korrekturen als neue Einträge; bisherige Angaben bleiben erhalten.</p><select aria-label="Fahrzeug" value={id} onChange={e=>{setId(e.target.value);setWert('');setQuelle('')}}><option value="">Fahrzeug auswählen</option>{fahrzeuge.map(f=><option key={f.id} value={f.id}>{[f.kennzeichen,f.marke,f.modell].filter(Boolean).join(' · ')}</option>)}</select>{id&&<><form onSubmit={e=>{e.preventDefault();run(async()=>{await rpc('technik_erfassen',{p_fahrzeug:id,...technikEingabe(merkmal,wert,quelle)});setWert('');setQuelle('');state.reload()},'Technische Angabe gespeichert')}}><label>Merkmal<select value={merkmal} onChange={e=>setMerkmal(e.target.value)}>{Object.entries(MERKMALE).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Wert<input required maxLength={200} value={wert} onChange={e=>setWert(e.target.value)}/></label><label>Quelle / Dokumentstand<input required maxLength={500} value={quelle} onChange={e=>setQuelle(e.target.value)}/></label><Btn disabled={busy}>Eintrag speichern</Btn></form><Loading state={state}/><p className="muted">Letzte 100 Einträge; bei Widersprüchen Originalquelle prüfen.</p>{(state.data||[]).filter(r=>r.fahrzeug_id===id).map(r=><div key={r.id}><strong>{MERKMALE[r.merkmal]}: {r.wert}</strong><p>Quelle: {r.quelle} · {new Date(r.erstellt_am).toLocaleString('de-DE',{timeZone:'Europe/Berlin'})}</p></div>)}</>}</Card>
}
