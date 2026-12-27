import {useState} from 'react'
import {Btn} from './ui'
import {REGELN,regelValid,regelnLesen,regelPruefen} from './lib/automatisierung'
export default function Automatisierungseditor({userId,werte,nav}){
 const key=`werkstatt.regeln.v1:${userId}`
 const [regeln,setRegeln]=useState(()=>regelnLesen(localStorage,key)),[art,setArt]=useState('rechnung'),[grenze,setGrenze]=useState('1'),[fehler,setFehler]=useState(false)
 const speichern=next=>{setRegeln(next);try{localStorage.setItem(key,JSON.stringify(next));setFehler(false)}catch{setFehler(true)}}
 const neu={art,grenze:Number(grenze),aktiv:true}
 return <section className="halle-karte"><h2>Eigene Automatisierungsregeln</h2><p className="muted">Persönliche Prüfregeln auf diesem Gerät. Auswertung beim Laden des Leitstands; kein Hintergrunddienst, keine Buchung, kein Versand. Treffer beziehen sich nur auf geladene Daten.</p>
 <form onSubmit={e=>{e.preventDefault();if(regelValid(neu)&&regeln.length<30)speichern([...regeln,neu])}}><div className="toolbar"><label>Wenn <select value={art} onChange={e=>setArt(e.target.value)}>{Object.entries(REGELN).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>Mindestens <input type="number" min="1" max="1000" step="1" required value={grenze} onChange={e=>setGrenze(e.target.value)}/></label><Btn type="submit" disabled={!regelValid(neu)||regeln.length>=30}>Prüfregel hinzufügen</Btn></div></form>
 {fehler&&<p className="hinweis">Speichern fehlgeschlagen; Änderungen gelten nur bis zum Verlassen der Seite.</p>}
 {regeln.map((r,i)=>{const p=regelPruefen(r,werte);return <div key={i}><p><strong>{REGELN[r.art]} ≥ {r.grenze}</strong> · {p.status}{p.anzahl!=null?` (${p.anzahl})`:''}</p><label><input type="checkbox" checked={r.aktiv} onChange={e=>speichern(regeln.map((a,j)=>j===i?{...a,aktiv:e.target.checked}:a))}/> Aktiv</label> {p.status==='treffer'&&<Btn onClick={()=>{if(window.location.hash.split('?')[0]===`#${p.ziel}`)document.querySelector('.leitstand-stats')?.scrollIntoView({behavior:'smooth',block:'center'});else nav(p.ziel)}}>Ansehen</Btn>} <Btn onClick={()=>speichern(regeln.filter((_,j)=>j!==i))}>Regel entfernen</Btn></div>})}
 </section>
}
