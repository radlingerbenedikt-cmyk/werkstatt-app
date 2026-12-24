import { cockpitMonate } from '../lib/cockpitMonate'
import {useState} from 'react'
import {rpc} from '../supabase'
import {Btn,Loading,useLoad} from '../ui'
import {isoDatum} from '../lib/format'
import {biQualitaet} from '../lib/biqualitaet'
export default function BIQualitaet(){
 const heute=isoDatum().slice(0,7),[monat,M]=useState(heute)
 const state=useLoad(async()=>{const [y,m]=monat.split('-').map(Number);const [rows,detail]=await Promise.all([cockpitMonate(y),rpc('bi_umsatz_monat',{p_jahr:y,p_monat:m})]);return {monat,rows,detail}},[monat])
 const checks=!state.loading&&!state.error&&state.data?.monat===monat?biQualitaet(state.data.rows,state.data.detail,Number(monat.slice(5))):null
 return <section><h2>BI-Datenqualität</h2><label>Monat<input type="month" min="1900-01" max={heute} value={monat} onChange={e=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value)&&e.target.value>='1900-01'&&e.target.value<=heute)M(e.target.value)}}/></label><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/>{checks&&<><p>{checks.filter(c=>c.ok).length} von {checks.length} Kontrollen bestanden.</p><ul>{checks.map(c=><li key={c.name}><strong>{c.ok?'OK':'Prüfen'}: {c.name}</strong>{!c.ok&&<p>{c.hinweis}</p>}</li>)}</ul></>}<p className="muted">Nur Plausibilitätskontrolle, keine Buchhaltungsprüfung. Laufender Monat unvollständig. Parallelabfragen können bei laufender Buchung abweichen. Keine automatische Änderung von Belegen.</p></section>
}
