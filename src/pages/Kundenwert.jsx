import {useState} from 'react'
import {supabase,q} from '../supabase'
import {Btn,Loading,Stueckweise,useLoad} from '../ui'
import {eur,num,datum,isoDatum} from '../lib/format'
import {kundenwert} from '../lib/kundenwert'
export default function Kundenwert(){
 const heute=isoDatum(),[jahr,J]=useState(heute.slice(0,4)),[rang,R]=useState('umsatz')
 const state=useLoad(async()=>({jahr,rows:await q(supabase.from('v_nachkalkulation').select('rechnung_id,kunde_id,kunde,rechnungsdatum,auftrag_id,erloes_netto,rohertrag,positionen_ohne_ek').gte('rechnungsdatum',jahr+'-01-01').lte('rechnungsdatum',jahr===heute.slice(0,4)?heute:jahr+'-12-31').order('rechnungsdatum',{ascending:false}).order('rechnung_id').limit(20000))}),[jahr])
 const d=!state.loading&&!state.error&&state.data?.jahr===jahr?state.data.rows:null
 const a=d?kundenwert(d,jahr===heute.slice(0,4)?heute:jahr+'-12-31'):null
 const liste=a?.liste.filter(g=>rang!=='rohertrag'||g.rohertrag!==null).sort((a,b)=>b[rang]-a[rang])||[]
 return <section><h2>Kundenwert · Jahresanalyse</h2><label>Jahr <input type="number" min="1900" max={heute.slice(0,4)} value={jahr} onChange={e=>{if(/^\d{4}$/.test(e.target.value)&&e.target.value>='1900'&&e.target.value<=heute.slice(0,4))J(e.target.value)}}/></label><Btn onClick={state.reload}>Aktualisieren</Btn><Loading state={state}/>
 {d&&d.length>=20000?<p className="hinweis">Abfragegrenze erreicht. Keine Auswertung, da Daten fehlen könnten.</p>:a&&<><div className="leitstand-stats">{[['Rechnungskunden',a.liste.length],['Wiederkehrquote (≥ 2 Aufträge)',a.wiederkehr===null?'–':num(a.wiederkehr)+' %'],['Seit ≥ 180 Tagen ohne Rechnung',a.inaktiv],['Ausgeschlossene Datensätze',a.ausgeschlossen]].map(([l,v])=><div className="halle-karte" key={l}><span className="muted">{l}</span><strong>{v}</strong></div>)}</div><label>Ranking <select value={rang} onChange={e=>R(e.target.value)}><option value="umsatz">Nettoumsatz</option><option value="rohertrag">Rohertrag (bekannte EK)</option><option value="auftraege">Auftragsanzahl</option></select></label><Stueckweise liste={liste}>{g=><div className="halle-karte" key={g.id}><strong>{g.name}</strong><span>Umsatz {eur(g.umsatz)} · Rohertrag {eur(g.rohertrag)} · Ø Rechnung {eur(g.mittel)}</span><span>{g.n} Rechnungen · {g.auftraege} zugeordnete Aufträge · letzte Rechnung {datum(g.letzte)}{g.inaktiv?' · länger inaktiv':''}</span>{g.ekFehlt&&<span className="muted">Rohertrag nicht vollständig belegbar</span>}</div>}</Stueckweise><p className="muted">Nur nicht stornierte festgeschriebene Rechnungen im gewählten Jahr. Aufträge sind keine tatsächlichen Besuche. Inaktivität ist kein Nachweis einer Abwanderung; Kunden ohne Rechnung im Zeitraum fehlen. Fehlende EK gemäß bestehender Nachkalkulation.</p></> }</section>
}
