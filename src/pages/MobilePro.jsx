import { useState } from 'react'
import { useRechte } from '../Rechte'
import { seitenRecht } from '../lib/rechte'
import { Link, useNavigate } from 'react-router-dom'
import { Btn, Card, Page, Loading, useLoad, useAction } from '../ui'
import { supabase, q } from '../supabase'
import Scanner from '../Scanner'
import { kalenderDatei } from '../lib/mobilepro'
import { fahrzeugZuCode } from '../lib/fahrzeugcode'
import { datum, uhr } from '../lib/format'
export default function MobilePro() {
  const darf = useRechte()
  const nav = useNavigate(), [scan, setScan] = useState(false), [run] = useAction()
  const state = useLoad(() => q(supabase.from('auftrag').select('id, termin, dauer_min, auftragsnr').gte('termin',new Date().toISOString()).neq('status','storniert').order('termin').limit(30)))
  const lesen = code => run(async () => {
    const f = await fahrzeugZuCode(supabase, q, code)
    if (!f) throw new Error('Kein gültiger Werkstatt-Fahrzeugcode')
    nav(`/kunden/${f.kunde_id}`)
  })
  const exportieren = a => run(async () => {
    const url = URL.createObjectURL(new Blob([kalenderDatei(a)],{type:'text/calendar;charset=utf-8'}))
    const link = document.createElement('a'); link.href=url; link.download='werkstatttermin.ics'; link.click(); setTimeout(()=>URL.revokeObjectURL(url),30000)
  })
  return <Page title="Mobil-Cockpit" sub="Schnellzugriff für die Halle">
    <Card title="Schnellaktionen"><div className="mobile-pro-grid">{[['/checkin','Check-in'],['/halle','Halle'],['/stempeluhr','Stempeluhr'],['/plan','Terminplan'],['/posteingang','Posteingang'],['/auftraege?neu=1','Neuer Auftrag'],['/einstellungen','Einstellungen / Push']].filter(([to])=>darf(seitenRecht(to))).map(([to,label])=><Link className="btn" key={to} to={to}>{label}</Link>)}<Btn onClick={()=>setScan(true)}>Fahrzeugcode scannen</Btn></div></Card>
    <Card title="Kalenderexport"><p className="muted">Bis zu 30 kommende Termine. Einzeldatei ohne Kundenname, Kennzeichen oder Auftragsdetails. Manuell in Kalender importieren.</p><Loading state={state}/>{(state.data||[]).map(a=><div className="mobile-pro-row" key={a.id}><span>{datum(a.termin)} · {uhr(a.termin)} · {a.auftragsnr}</span><Btn onClick={()=>exportieren(a)}>ICS exportieren</Btn></div>)}</Card>
    {scan&&<Scanner titel="Fahrzeugcode" onCode={lesen} onClose={()=>setScan(false)}/>}
  </Page>
}
