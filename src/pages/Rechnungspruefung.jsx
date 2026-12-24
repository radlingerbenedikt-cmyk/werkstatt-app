import { useState } from 'react'
import { q, supabase } from '../supabase'
import { Card, Loading, Table } from '../ui'
import { eur, num } from '../lib/format'
import { pruefeRechnung } from '../lib/rechnungspruefung'

export default function Rechnungspruefung({ w, pos }) {
  const [id, setId] = useState('')
  const state = useLoadDaten(w)
  const auswahl = (state.data?.bestellungen || []).find(b => b.id === id)
  let rows = [], fehler = ''
  if (auswahl) { try { rows = pruefeRechnung(auswahl.bestellposition, pos) } catch(e) { fehler = e.message } }
  return <Card title="Rechnungsprüfung – Bestellabgleich">
    <p className="muted">Ein Beleg gegen eine Bestellung. Wareneingang und Rechnung sind hier nicht unabhängig erfasst. Teil- und Sammellieferungen manuell prüfen; keine Zahlungsfreigabe.</p>
    <Loading state={state}/>
    {!w.lieferant_id && <p>Lieferant fehlt.</p>}
    {state.data && <>
      {state.data.duplikate.length > 0 && <div className="hinweis">Mögliche Doppelrechnung: gleiche Lieferanten-Rechnungsnummer in einem anderen Wareneingang.</div>}
      {!w.rechnung_lieferant_nr && <p className="muted">Keine Rechnungsnummer: Dublettenprüfung nicht möglich.</p>}
      <label>Bestellung auswählen <select value={id} onChange={e=>setId(e.target.value)}><option value="">— auswählen —</option>{state.data.bestellungen.map(b=><option key={b.id} value={b.id}>{b.nr} · {b.status}</option>)}</select></label>
      <p className="muted">Maximal 100 jüngste bestellte oder gelieferte Bestellungen dieses Lieferanten.</p>
    </>}
    {fehler && <div className="hinweis">{fehler}</div>}
    {auswahl && !fehler && <><p>{rows.filter(r=>r.auffaellig).length} auffällige Artikel · {eur(rows.reduce((s,r)=>s+Math.max(0,r.preisabweichung||0),0))} mögliche Mehrkosten aus Preisabweichungen.</p><Table rows={rows} cols={[
      {key:'name',label:'Artikel'}, {key:'soll',label:'Bestellt',render:r=>num(r.soll)}, {key:'ist',label:'Beleg',render:r=>num(r.ist)}, {key:'mengenabweichung',label:'Mengenabweichung',render:r=>num(r.mengenabweichung)}, {key:'sollpreis',label:'EK Soll',render:r=>r.sollpreis==null?'–':eur(r.sollpreis)}, {key:'istpreis',label:'EK Beleg',render:r=>r.istpreis==null?'–':eur(r.istpreis)}, {key:'preisabweichung',label:'Preisabweichung gesamt',render:r=>r.preisabweichung==null?'–':eur(r.preisabweichung)}
    ]}/></>}
  </Card>
}
import { useLoad } from '../ui'
function useLoadDaten(w) {
  return useLoad(async()=>{
    if (!w.lieferant_id) return {bestellungen:[],duplikate:[]}
    const [bestellungen,duplikate] = await Promise.all([q(supabase.from('bestellung').select('id,nr,status,bestellposition(artikel_id,bezeichnung,menge,ek_netto)').eq('lieferant_id',w.lieferant_id).in('status',['bestellt','geliefert']).order('erstellt_am',{ascending:false}).limit(100)),
      w.rechnung_lieferant_nr ? q(supabase.from('wareneingang').select('id').eq('lieferant_id',w.lieferant_id).eq('rechnung_lieferant_nr',w.rechnung_lieferant_nr).neq('id',w.id).limit(10)) : []])
    return {bestellungen,duplikate}
  },[w.id,w.lieferant_id,w.rechnung_lieferant_nr])
}
