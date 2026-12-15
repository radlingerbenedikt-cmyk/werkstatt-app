import { useState } from 'react'
import { eur,num } from '../lib/format'
import { jahresplanung } from '../lib/jahresplanung'
const felder=[['ausfall','Zusätzliche Ausfallwochen',52],['produktivitaet','Produktive Anwesenheitszeit (%)',100],['rate','Rohertrag je produktiver Stunde (€)'],['tilgung','Jährliche Tilgung (€)'],['invest','Jährliche Investitionsauszahlungen (€)']]
export default function Jahresplanung({firma}){
 const [s,set]=useState({ausfall:'0',produktivitaet:'85',rate:'',tilgung:'0',invest:'0'})
 const j=jahresplanung(firma,s)
 return <section><h2>Jahresplanung</h2><p className="muted">Unverbindliches Szenario auf Basis deiner Firmeneinstellungen. Eingaben werden nicht gespeichert.</p><div className="form">{felder.map(([k,l,max])=><label key={k}>{l}<input type="number" min="0" max={max} step="any" value={s[k]} onChange={e=>set(v=>({...v,[k]:e.target.value}))}/></label>)}</div>
 {!j?<p className="hinweis">Bitte vollständige, gültige Planwerte und Firmeneinstellungen ergänzen. Ausfallwochen dürfen die Arbeitswochen nicht überschreiten.</p>:<div className="leitstand-stats">{[['Anwesenheit im Jahr',num(j.anwesenheit)+' h'],['Produktive Stunden',num(j.produktiv)+' h'],['Jahresrohertrag',eur(j.roh)],['Kalkulatorische Jahreskosten',eur(j.kosten)],['Kalkulatorischer Überschuss',eur(j.ergebnis)],['Abweichung vom Jahresziel',eur(j.zielabweichung)],['Mindestrohertrag je produktiver Stunde',eur(j.mindest)],['Zielrate je produktiver Stunde',eur(j.zielrate)],['Rechnerischer Rest nach Tilgung und Investitionen',eur(j.rest)]].map(([l,v])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{v}</strong></div>)}</div>}
 <p className="muted">Arbeitswochen enthalten bereits geplanten Urlaub. Zusätzliche Ausfälle werden davon abgezogen. Der rechnerische Rest ist keine Liquiditätsprognose: Zahlungszeitpunkte, Steuern, Abschreibungen und Finanzierung fehlen. Investitionen und Tilgung werden nicht als Betriebskosten verbucht.</p></section>
}
