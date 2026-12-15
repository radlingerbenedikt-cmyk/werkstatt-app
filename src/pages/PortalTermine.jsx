import { useState } from 'react'
import { rpc } from '../supabase'
import { useLoad, useAction } from '../ui'
import { portalTerminArgumente, terminStatus } from '../lib/portaltermine'
const zeit = x => new Date(x).toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'medium',timeStyle:'short'})
export default function PortalTermine({token,fahrzeuge}) {
 const angebot=useLoad(()=>rpc('termin_angebot'),[])
 const liste=useLoad(()=>rpc('portal_termine',{p_token:token}),[token])
 const [wahl,W]=useState(''), [kz,K]=useState(''), [start,S]=useState(''), [notiz,N]=useState('')
 const [run,busy]=useAction()
 const optionen=[...(angebot.data?.leistungen||[]).map(x=>({...x,art:'leistung',titel:x.name})),...(angebot.data?.aktionen||[]).filter(x=>x.frei>0).map(x=>({...x,art:'aktion'}))]
 const item=optionen.find(x=>`${x.art}:${x.id}`===wahl)
 const slots=useLoad(async()=>item?(await rpc(item.art==='aktion'?'aktion_slots':'termin_slots',item.art==='aktion'?{p_aktion:item.id}:{p_leistung:item.id,p_tage:28})||[]).map(x=>typeof x==='string'?x:x.start):[],[wahl])
 const senden=e=>{e.preventDefault();run(async()=>{try{await rpc('portal_termin_buchen',portalTerminArgumente(token,kz,item,start,notiz,slots.data));S('');N('');liste.reload()}finally{slots.reload()}},'Terminanfrage gesendet – Bestätigung ausstehend')}
 return <section className="portal-karte"><h2>Meine Termine</h2><p className="muted">Anfragen sind erst nach Bestätigung verbindlich. Uhrzeiten in deutscher Ortszeit.</p>
 {liste.error?<p>Terminliste nicht verfügbar. <button className="btn" onClick={liste.reload}>Erneut versuchen</button></p>:liste.loading?<p>Lädt …</p>:(liste.data||[]).map(t=><div className="portal-zeile" key={t.id}><div><b>{t.leistung}</b><div>{t.kennzeichen} · {zeit(t.start)}</div><div>{terminStatus(t.status)}</div></div></div>)}
 <button className="btn" onClick={liste.reload}>Status aktualisieren</button>
 {angebot.error?<p>Online-Angebot nicht verfügbar.</p>:angebot.loading?<p>Lädt …</p>:!angebot.data?.firma?.online?<p>Online-Anfragen derzeit nicht verfügbar.</p>:<form onSubmit={senden} className="form" style={{gridTemplateColumns:'1fr'}}>
 <label className="field">Fahrzeug<select required value={kz} onChange={e=>K(e.target.value)}><option value="">Bitte wählen</option>{fahrzeuge.filter(f=>f.kennzeichen).map((f,i)=><option key={i} value={f.kennzeichen}>{f.kennzeichen} · {f.fahrzeug}</option>)}</select></label>
 <label className="field">Leistung<select required value={wahl} onChange={e=>{W(e.target.value);S('')}}><option value="">Bitte wählen</option>{optionen.map(x=><option key={`${x.art}:${x.id}`} value={`${x.art}:${x.id}`}>{x.titel}</option>)}</select></label>
 <label className="field">Wunschtermin<select required disabled={!item||slots.loading||!!slots.error} value={start} onChange={e=>S(e.target.value)}><option value="">{slots.loading?'Lädt …':'Bitte wählen'}</option>{(slots.data||[]).map(x=><option key={x} value={x}>{zeit(x)}</option>)}</select></label>
 {slots.error&&<p>Freie Zeiten nicht verfügbar.</p>}{item&&!slots.loading&&!slots.error&&!slots.data?.length&&<p>Keine freien Zeiten.</p>}
 <label className="field">Anmerkung<textarea maxLength={500} value={notiz} onChange={e=>N(e.target.value)}/></label>
 <button className="btn primary" disabled={busy||slots.loading||!!slots.error||!kz||!wahl||!start||!slots.data?.includes(start)}>Termin anfragen</button></form>}
 <p className="muted">Für Verschiebung oder Stornierung bitte die Werkstatt kontaktieren. Hier erscheinen nur über dieses Portal angefragte Termine (max. 100, ab 30 Tagen rückwirkend).</p></section>
}
