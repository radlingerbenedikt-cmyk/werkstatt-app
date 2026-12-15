import { useState } from 'react'
import { supabase, q } from '../supabase'
import { Card, Stat, Table, Loading, useLoad, Btn } from '../ui'
import { eur, num } from '../lib/format'
import { lagerAnalyse } from '../lib/lagercontrolling'
export default function Lagercontrolling({ revision }) {
 const [tage,setTage]=useState(180)
 const state=useLoad(()=>q(supabase.from('v_lagercontrolling').select('*').order('id').limit(1000)),[revision])
 const a=lagerAnalyse(state.data||[],tage)
 return <Card title="Lagercontrolling" actions={<Btn onClick={state.reload}>Aktualisieren</Btn>}>
 <Loading state={state}/>
 {state.data && <><p className="muted">Aktive Artikel mit positivem Bestand, bewertet zum aktuellen EK. Maximal 1.000 Artikel; bei Erreichen der Grenze ist die Auswertung möglicherweise unvollständig.</p>
 {state.data.length>=1000 && <p className="fehler">Abfragegrenze erreicht – Summen und ABC-Klassen möglicherweise unvollständig.</p>}
 <div className="toolbar"><label>Ohne Verkauf und Zugang seit <select value={tage} onChange={e=>setTage(Number(e.target.value))}>{[30,90,180,365].map(t=><option key={t} value={t}>{t} Tagen</option>)}</select></label></div>
 <div className="stats"><Stat label="Lagerwert" value={eur(a.gesamt)}/><Stat label="Inaktiver Lagerwert" value={eur(a.gebunden)}/><Stat label="Inaktive Artikel" value={a.inaktiv.length}/></div>
 <Table rows={a.artikel} cols={[{key:'bezeichnung',label:'Artikel'},{key:'abc',label:'ABC (Lagerwert)'},{key:'wert',label:'EK-Wert',render:x=>eur(x.wert)},{key:'reichweite',label:'Reichweite (Tage)',render:x=>x.reichweite===null?'–':num(x.reichweite)},{key:'status',label:'Prüfhinweis',render:x=>x.unbekannt?'Historie fehlt':x.inaktiv?'Rückgabe / Abverkauf prüfen':'–'}]}/>
 <p className="muted">ABC nach Kapitalbindung (80/95 % kumuliert), nicht nach Umsatz. Reichweite basiert auf Brutto-Verkaufsmenge der letzten 365 Tage; keine Absatzprognose. Keine automatische Bestandsänderung.</p></>}
 </Card>
}
