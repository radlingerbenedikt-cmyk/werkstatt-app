import {useState} from 'react'
import {eur} from '../lib/format'
import { Btn, Field, Stat } from '../ui'
import {kooperation} from '../lib/kooperation'
export default function KooperationVorschau(){
 const [partner,P]=useState(''),[monat,M]=useState(''),[pauschale,B]=useState('0'),[richtung,R]=useState('forderung'),[zeilen,Z]=useState([])
 const k=kooperation(pauschale,richtung,zeilen)
 const update=(i,key,value)=>Z(old=>old.map((z,j)=>i===j?{...z,[key]:value}:z))
 const auswahl=(value,change)=><select value={value} onChange={e=>change(e.target.value)}><option value="forderung">Wir erhalten</option><option value="verbindlichkeit">Wir zahlen</option></select>
 return <><p className="muted">Nur für die eigene Firma. Manuelle Netto-Abstimmung, keine Rechnung, keine Buchung, keine Speicherung oder Übertragung an Partner.</p><div className="form"><Field label="Kooperationspartner"><input value={partner} onChange={e=>P(e.target.value)}/></Field><Field label="Abrechnungsmonat"><input type="month" value={monat} onChange={e=>M(e.target.value)}/></Field><Field label="Nutzungspauschale netto (€)"><input type="number" min="0" step="0.01" value={pauschale} onChange={e=>B(e.target.value)}/></Field><Field label="Richtung der Pauschale">{auswahl(richtung,R)}</Field></div>
 {zeilen.map((z,i)=><div className="form koop-zeile" key={i}><Field label="Leistung / Material / Infrastruktur"><input value={z.text} onChange={e=>update(i,'text',e.target.value)}/></Field><Field label="Nettobetrag (€)"><input type="number" min="0" step="0.01" value={z.betrag} onChange={e=>update(i,'betrag',e.target.value)}/></Field><Field label="Richtung">{auswahl(z.richtung,v=>update(i,'richtung',v))}</Field><Btn variant="ghost" className="small" onClick={()=>Z(old=>old.filter((_,j)=>i!==j))}>✕ Entfernen</Btn></div>)}
 <Btn className="small" onClick={()=>Z(old=>[...old,{text:'',betrag:'0',richtung:'forderung'}])}>+ Position</Btn>
 {k?<div className="stats" style={{marginTop:14}}>{[['Netto-Forderungen',k.forderung],['Netto-Verbindlichkeiten',k.verbindlichkeit],['Rechnerischer Nettosaldo',k.saldo]].map(([l,v])=><Stat key={l} label={l} value={eur(v)}/>)}</div>:<p className="hinweis">Bitte alle Positionen vollständig und mit gültigen Beträgen erfassen.</p>}
 <p className="muted">Ein positiver Saldo bedeutet einen rechnerischen Überschuss zugunsten der eigenen Firma. Umsatzsteuer, tatsächliche Zahlungen und rechtliche Aufrechnung sind nicht berücksichtigt. Leistungen separat ordnungsgemäß abrechnen.</p></>
}
