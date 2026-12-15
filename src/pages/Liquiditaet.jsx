import { useState } from 'react'
import { eur } from '../lib/format'
import { liquiditaet } from '../lib/liquiditaet'
const namen=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']
const felder=[['eingang','Zahlungseingänge brutto'],['betrieb','Betriebsauszahlungen brutto'],['steuer','Steuerzahlungen an Finanzamt'],['tilgung','Tilgung'],['invest','Investitionsauszahlungen brutto'],['entnahme','Private Entnahmen / Ausschüttungen']]
const leer=()=>namen.map(()=>Object.fromEntries(felder.map(([k])=>[k,'0'])))
export default function Liquiditaet(){
 const [start,S]=useState(''),[reserve,R]=useState(''),[monate,M]=useState(leer),[monat,W]=useState(0)
 const l=liquiditaet(start,reserve,monate)
 return <section><h2>Liquiditätsplanung</h2><p className="muted">Zwölf Monate ab Januar. Zahlungszeitpunkte statt Rechnungsdatum. Szenario wird nicht gespeichert.</p><div className="form"><label>Kontostand am 1. Januar (€)<input type="number" step="0.01" value={start} onChange={e=>S(e.target.value)}/></label><label>Mindestreserve (€)<input type="number" min="0" step="0.01" value={reserve} onChange={e=>R(e.target.value)}/></label><label>Monat bearbeiten<select value={monat} onChange={e=>W(Number(e.target.value))}>{namen.map((n,i)=><option key={n} value={i}>{n}</option>)}</select></label>{felder.map(([k,label])=><label key={k}>{label} (€)<input type="number" min="0" step="0.01" value={monate[monat][k]} onChange={e=>{const v=e.target.value;M(old=>old.map((m,i)=>i===monat?{...m,[k]:v}:m))}}/></label>)}</div>
 {!l?<p className="hinweis">Bitte Kontostand, Reserve und gültige Monatsbeträge eingeben.</p>:<><div className="leitstand-stats">{[['Kontostand Jahresende',l.ende],['Niedrigster geplanter Kontostand',l.minimum],['Zusätzlicher Reservebedarf',l.reservebedarf],['Veränderung im Jahr',l.veraenderung]].map(([k,v])=><div className="halle-karte" key={k}><span className="muted">{k}</span><strong>{eur(v)}</strong></div>)}</div>{l.zeilen.map((z,i)=><div className="halle-karte" key={i}><strong>{namen[i]} · {eur(z.saldo)}</strong><p>Ein: {eur(z.eingang)} · Aus: {eur(z.ausgang)}</p>{z.luecke>0&&<p className="hinweis">Reserve unterschritten: {eur(z.luecke)}</p>}</div>)}</>}
 <p className="muted">Alle Beträge manuell nach Zahlungsmonat erfassen. Steuererstattungen als Eingang, Zinsen als Betriebsauszahlung. Keine Doppelzählung von Investitionen oder Entnahmen. Nullwerte sind Platzhalter, keine Prognose. Untermonatliche Engpässe werden nicht erkannt.</p></section>
}
