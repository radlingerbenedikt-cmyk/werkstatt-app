import { useState } from 'react'
import { Field, Btn } from '../ui'
import { eur } from '../lib/format'
import { oelpreis } from '../lib/oelpreis'
import {ZahlEin} from '../ZahlEin'
const leer={grundpreis:'',inklLiter:'',liter:'',aufpreis:'',qualitaet:'',ekLiter:'',filter:'',sonst:'',minimum:''}
const beispiel={grundpreis:99,inklLiter:4,liter:5,aufpreis:15,qualitaet:0,ekLiter:6,filter:9,sonst:3,minimum:60}
export default function Oelpreis({ust,onUebernehmen}) {
  const [f,setF]=useState(leer)
  const k=oelpreis({...f,ust})
  return <details><summary>Ölwechsel-Preisstaffel vergleichen</summary>
    <p className="muted">Verkaufspreise brutto, Einkaufskosten ohne abzugsfähige Vorsteuer. Qualitätsaufschlag je Fahrzeug; tatsächlichen Öl-Einkaufspreis passend zur Qualität eingeben.</p>
    <Btn onClick={()=>setF({...beispiel})}>Beispiel laden</Btn>
    <div className="form">{[['grundpreis','Grundpreis brutto (€)'],['inklLiter','Enthaltene Liter'],['liter','Benötigte Liter'],['aufpreis','Aufpreis je zusätzlichem Liter brutto (€)'],['qualitaet','Qualitätsaufschlag brutto (€)'],['ekLiter','Öl-Einkauf je Liter (€)'],['filter','Filter-Einkauf (€)'],['sonst','Dichtring, Entsorgung, sonstiges (€)'],['minimum','Mindestdeckungsbeitrag (€)']].map(([key,label])=><Field key={key} label={label}><ZahlEin value={f[key]} onChange={e=>setF({...f,[key]:e.target.value})}/></Field>)}</div>
    {k ? <><div className="grid2">{[['Angebot brutto',k.brutto],['Materialkosten',k.material],['Deckungsbeitrag',k.db],['Mindestpreis brutto',k.mindestpreis]].map(([l,v])=><div key={l}><span className="muted">{l}</span><br/><b>{eur(v)}</b></div>)}</div>
    {k.unterZiel && <p className="info">Mindestdeckungsbeitrag wird unterschritten.</p>}
    <h4>Preisvergleich</h4>{[99,119,150].map(p=>{const v=oelpreis({...f,grundpreis:p,ust});return <p key={p}>Grundpreis {eur(p)} → Angebot {eur(v.brutto)} · Deckungsbeitrag {eur(v.db)} {v.unterZiel?'(unter Ziel)':''}</p>})}
    <Btn onClick={()=>onUebernehmen(k)}>Preis und Material in Planung übernehmen</Btn><p className="muted">Übernimmt ein einzelnes Fahrzeug als Durchschnittswert. Keine Rechnung oder Buchung wird geändert.</p></>:<p className="muted">Bitte alle Werte eingeben (auch 0, falls nicht zutreffend).</p>}
  </details>
}
