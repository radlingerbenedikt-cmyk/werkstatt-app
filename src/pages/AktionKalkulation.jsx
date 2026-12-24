import { useState } from 'react'
import { Field, Btn, useAction, useLoad } from '../ui'
import { useAendern } from '../useAendern'
import { supabase, q, rpc } from '../supabase'
import { eur } from '../lib/format'
import { darf } from '../lib/rechte'
import Oelpreis from './Oelpreis'
import { aktionKalkulation } from '../lib/aktion-kalkulation'
import {ZahlEin} from '../ZahlEin'
export default function AktionKalkulation({ ak, firma }) {
  const mins = t => { const [h,m] = t.split(':').map(Number); return h*60+m }
  const [f,setF] = useState(() => ({ anzahl: ak.plan_anzahl ?? ak.buchungen.length, preis: ak.plan_preis ?? ak.festpreis_brutto ?? '', material: ak.plan_material ?? '', arbeit: ak.plan_arbeit ?? ak.raster_min, fixkosten: ak.plan_fixkosten ?? '' }))
  const basis = { ...f, minuten: mins(ak.bis)-mins(ak.von), raster: ak.raster_min, plaetze: ak.plaetze_je_slot, ust: firma?.kleinunternehmer ? 0 : firma?.standard_ust }
  const k = aktionKalkulation(basis)
  const [run,busy] = useAction()
  const aendern = useAendern(ak)
  const ist = useLoad(() => rpc('aktion_ist', { p_aktion: ak.id }), [ak.id])
  const speichern = () => run(async () => {
    if (!k || !Number.isInteger(Number(f.arbeit))) throw new Error('Bitte gültige ganze Bearbeitungsminuten eingeben.')
    if (!(await aendern('aktionstag', Object.fromEntries(Object.entries(f).map(([key,v])=>['plan_'+key,Number(v)]))))) return false
  }, 'Planung gespeichert')
  return <details className="aktion-kalk"><summary>Wirtschaftlichkeit planen</summary>
    <p className="muted">Nur Planung, keine Rechnungsdaten. Buchungen enthalten auch offene Anfragen. Materialkosten ohne abzugsfähige Vorsteuer; Tageskosten einschließlich gewünschtem Unternehmerlohn eingeben.</p>
    <div className="form">{[['anzahl','Fahrzeuge',1],['preis','Ø Preis brutto (€)',0.01],['material','Material je Fahrzeug (€)',0.01],['arbeit','Bearbeitung je Fahrzeug (Min.)',1],['fixkosten','Weitere Tageskosten (€)',0.01]].map(([key,label,step]) => <Field key={key} label={label}><ZahlEin value={f[key]} onChange={e=>setF({...f,[key]:e.target.value})}/></Field>)}</div>
    {!k ? <p className="muted">Bitte alle Werte gültig eingeben. Wenn keine weiteren Tageskosten anfallen, 0 eintragen.</p> : <>
      <p><b>{k.kapazitaet} Fahrzeuge</b> rechnerische Kapazität · {k.auslastung == null ? '–' : Math.round(k.auslastung)+' %'} geplant</p>
      {k.ueberbucht && <div className="info">Geplante Menge überschreitet die rechnerische Kapazität.</div>}
      <div className="grid2">{[['Umsatz brutto',k.brutto],['Umsatz netto',k.netto],['Materialkosten',k.material],['Deckungsbeitrag',k.db],['Nach Tageskosten',k.rest],['Deckungsbeitrag je Öffnungsstunde',k.proStunde]].map(([l,v])=><div key={l}><span className="muted">{l}</span><br/><b>{eur(v)}</b></div>)}</div>
      <p>Break-even: {k.breakEven == null ? 'kein positiver Stückdeckungsbeitrag' : `${k.breakEven} Fahrzeuge${k.breakEven > k.kapazitaet ? ' (über Kapazität)' : ''}`}</p>
      <p className="muted">Kapazität setzt unabhängige Arbeitsplätze und genügend Personal voraus. Keine Pausen oder Ausfälle eingerechnet. Die Planung wird erst beim Speichern übernommen.</p>
      {darf('preise') && <Btn variant="primary" disabled={busy || !Number.isInteger(Number(f.arbeit))} onClick={speichern}>Planung speichern</Btn>}
    </>}
    <Oelpreis ust={basis.ust} onUebernehmen={v=>setF(old=>({...old,preis:v.brutto,material:v.material}))}/>
    <h4>Soll-Ist-Vergleich</h4>
    {!darf('rechnungen') ? <p className="muted">Dafür fehlt das Recht „Rechnungen“.</p> : ist.loading ? <p>Rechnungen werden geladen …</p> : ist.error ? <p>Rechnungsumsatz konnte nicht geladen werden.</p> : ist.data && <>
      <p>Festgeschriebener Umsatz netto: <b>{eur(ist.data.netto)}</b> · {ist.data.belege} Belege einschließlich Stornos</p>
      {k && <p>Abweichung zum aktuellen Plan netto: <b>{eur(Number(ist.data.netto)-k.netto)}</b></p>}
      <p className="muted">Alle verknüpften Belege unabhängig vom Rechnungsdatum. Kein Zahlungseingang und kein Ist-Gewinn.</p>
      <Btn onClick={ist.reload}>Rechnungsumsatz aktualisieren</Btn>
    </>}
  </details>
}
