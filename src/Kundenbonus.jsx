import {useState} from 'react'
import {rpc} from './supabase'
import {Card,Btn,SearchSelect,useLoad,useAction,Loading} from './ui'
import {sucheKunden} from './lib/daten'
import {bonusEingabe} from './lib/kundenbonus'
import {datumZeit} from './lib/format'
export default function Kundenbonus(){
 const [kunde,K]=useState(null), id=kunde?.id||'', [punkte,P]=useState(''), [grund,G]=useState('')
 const [run,busy]=useAction()
 const stand=useLoad(async()=>id?{...(await rpc('bonus_stand',{p_kunde:id})),kunde:id}:null,[id])
 const d=stand.data?.kunde===id?stand.data:null, eingabe=bonusEingabe(punkte,grund,d?.punkte)
 return <Card title="Kundenbonus"><p>Freiwilliges Punkteprogramm. Punkte sind kein Geldguthaben; Rabatte werden separat kalkuliert. Teilnahme nur nach Zustimmung erfassen.</p><SearchSelect label="Kunde" value={kunde} search={sucheKunden} render={k=>[k.anzeigename,k.kundennr].filter(Boolean).join(' · ')} onSelect={k=>{K(k);P('');G('')}}/>{id&&<><Loading state={stand}/>{!stand.loading&&!stand.error&&d&&<><p><b>{d.punkte} Punkte</b> · {d.aktiv?'Aktiv':'Nicht aktiv'}</p><Btn disabled={busy} onClick={()=>run(async()=>{await rpc('bonus_teilnahme',{p_kunde:id,p_aktiv:!d.aktiv});stand.reload()})}>{d.aktiv?'Teilnahme beenden':'Zustimmung liegt vor – aktivieren'}</Btn>{d.aktiv&&<><p>Positive Punkte vergeben, negative Punkte korrigieren oder einlösen.</p><input aria-label="Punkte" type="number" value={punkte} onChange={e=>P(e.target.value)}/><input aria-label="Grund" placeholder="Begründung" maxLength={200} value={grund} onChange={e=>G(e.target.value)}/><Btn disabled={busy||!eingabe} onClick={()=>run(async()=>{await rpc('bonus_buchen',{p_kunde:id,p_punkte:eingabe.punkte,p_grund:eingabe.grund});P('');G('');stand.reload()})}>Punkte buchen</Btn>{!eingabe&&(punkte!==''||grund!=='')&&<p className="muted" role="status">{!Number.isInteger(Number(punkte))||!Number(punkte)?'Bitte eine ganze Zahl eintragen, nicht 0.':d.punkte+Number(punkte)<0?`Es sind nur ${d.punkte} Punkte da.`:!grund.trim()?'Bitte noch eine Begründung eintragen.':'Diese Buchung ist so nicht möglich. Bitte Punkte und Begründung prüfen.'}</p>}</>}<h3>Letzte Buchungen</h3>{(d.verlauf||[]).map(b=><p key={b.id}>{datumZeit(b.erstellt_am)} · {b.punkte>0?'+':''}{b.punkte} · {b.grund}</p>)}</>}</>}</Card>
}
