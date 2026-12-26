import PerformancePro from './PerformancePro'
import AssistenzPro from './AssistenzPro'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { Btn, Loading, useLoad } from '../ui'
import { useLive } from '../Fenster'
import { mitCache } from '../lib/offline'
import { regelWerte } from '../lib/automatisierung'
import Automatisierungseditor from '../Automatisierungseditor'
import { datumZeit, isoDatum } from '../lib/format'
import { leitstand } from '../lib/leitstand'
import { fehlteile } from '../lib/fehlteile'
import { werkstattaufgaben } from '../lib/werkstattaufgaben'
import { werkstattassistent } from '../lib/werkstattassistent'
import { darf } from '../lib/rechte'
import HofPlan from '../HofPlan'
import KurzListe from '../KurzListe'
import Kapazitaet from './Kapazitaet'
import Workflow from './Workflow'
const MAX_AUFTRAEGE = 1000   // offene Aufträge; alles andere wird vollständig gelesen
const stunden = m => `${Math.floor(m/60)} h ${m%60} min`
export default function Leitstand({userId}){
 const nav=useNavigate(), [filter,setFilter]=useState('alle')
 useLive(()=>state.reload())
 const state=useLoad(()=>mitCache('leitstand',async()=>{
  const auftraege=await q(supabase.from('auftrag').select('id,auftragsnr,status,termin,dauer_min,kundenwunsch,abholung,benachrichtigt_am,buehne_id,unterschrieben_am,da_seit,kunde(anzeigename),fahrzeug(kennzeichen,marke,modell)').in('status',['angenommen','in_arbeit','fertig']).order('termin',{ascending:true,nullsFirst:false}).order('id').limit(MAX_AUFTRAEGE))
  const ids=auftraege.map(a=>a.id), stapel=l=>Array.from({length:Math.ceil(l.length/50)},(_,i)=>l.slice(i*50,i*50+50))
  const jeStapel=async(l,frage)=>(await Promise.all(stapel(l).map(b=>q(frage(b))))).flat()
  const teile=async()=>{
   const positionen=ids.length?await q(supabase.from('auftragsposition').select('auftrag_id,artikel_id,menge').in('auftrag_id',ids).order('id')):[]
   const nr=[...new Set(positionen.map(p=>p.artikel_id).filter(Boolean))]
   const [artikel,bestand]=await Promise.all([jeStapel(nr,b=>supabase.from('artikel').select('id,bezeichnung,einheit,bestandsgefuehrt,aktiv').in('id',b)),jeStapel(nr,b=>supabase.from('v_lagerbestand').select('id,bestand').in('id',b))])
   return {positionen,artikel,bestand}
  }
  // Nur Autos, zu denen es etwas zu prüfen gibt: HU fällig oder Wartungsziel eingetragen
  const autos=async()=>{
   const auto=()=>supabase.from('fahrzeug').select('id,kunde_id,kennzeichen,naechste_hu,km_stand,km_datum,kunde(aktiv)').eq('aktiv',true)
   const hu=q(auto().lte('naechste_hu',isoDatum(new Date(Date.now()+31*86400000)))).catch(()=>null)
   const wartung=await q(supabase.from('wartungsintervall').select('id,fahrzeug_id,arbeit,faellig_am,faellig_km').order('erstellt_am',{ascending:false}).order('id',{ascending:false})).catch(()=>null)
   const mitZiel=[...new Set((wartung||[]).map(w=>w.fahrzeug_id))]
   const l=await Promise.all([hu,mitZiel.length?q(auto().in('id',mitZiel)).catch(()=>null):[]])
   return {wartung,fahrzeuge:l.includes(null)?null:[...new Map(l.flat().filter(a=>a.kunde?.aktiv!==false).map(a=>[a.id,a])).values()]}
  }
  // Alles, was nicht aufeinander wartet, gleichzeitig: Über das Internet kostet jede Runde Zeit
  const [zeiten,{positionen,artikel,bestand},buehnen,freigaben,rechnungen,posten,retouren,{wartung,fahrzeuge}]=await Promise.all([
   ids.length?q(supabase.from('v_auftrag_zeit').select('auftrag_id,minuten,laeuft_seit').in('auftrag_id',ids)):[],
   teile(),
   q(supabase.from('hebebuehne').select('id,name,art,aktiv').eq('aktiv',true).order('sort')),
   jeStapel(ids,b=>supabase.from('freigabe').select('id,auftrag_id,status,gueltig_bis').in('auftrag_id',b).eq('status','offen').order('id')),
   jeStapel(ids,b=>supabase.from('rechnung').select('id,auftrag_id,typ,status,storno_von_id').in('auftrag_id',b).eq('status','festgeschrieben').order('id')),
   q(supabase.from('v_offene_posten').select('id,rechnungsnr,zahlungsziel,offen,tage_ueberfaellig')).catch(()=>null),
   q(supabase.from('retourenfall').select('status,frist').in('status',['offen','versandt'])).catch(()=>null),
   autos(),
  ])
  return {auftraege,buehnen,zeiten,positionen,artikel,bestand,freigaben,rechnungen,posten,retouren,fahrzeuge,wartung,stand:new Date().toISOString()}
 }),[])
 const d=state.data, k=d&&leitstand(d.auftraege,d.zeiten,new Date(d.stand))
 const material=d?.positionen?fehlteile(d.auftraege,d.positionen,d.artikel,d.bestand):null
 const aufgaben=d?.freigaben&&d?.rechnungen?werkstattaufgaben(k.liste,d.freigaben,d.rechnungen,d.stand).filter(x=>darf('rechnungen')||x.art!=='rechnung'):null
 const assistent=d&&werkstattassistent({aufgaben,material,auftraege:k.liste,posten:d.posten})
 const liste=k?.liste.filter(a=>filter==='alle'||(filter==='heute'&&a.heute&&a.status!=='fertig')||(filter==='ueber'&&a.ueber)||(filter==='fertig'&&a.status==='fertig'))||[]
 return <div className="leitstand"><h1>Werkstatt-Leitstand</h1><Btn variant="primary" onClick={state.reload} disabled={state.loading}>Aktualisieren</Btn><Loading state={state}/>{d&&<>
 <p className="muted">Stand: {datumZeit(d.stand)} {d._offlineStand?'· Offline, gespeicherter Stand':''}</p>
 {d.auftraege.length>=MAX_AUFTRAEGE&&<p className="hinweis">Anzeige auf {MAX_AUFTRAEGE} Aufträge begrenzt. Summen können unvollständig sein.</p>}
 <div className="leitstand-stats">{[['Offen',k.offen],['Heute geplant',k.heute],['Abholbereit',k.fertig],['Termin überzogen',k.ueber],['Geschätzter Restaufwand',stunden(k.rest)]].map(([label,v])=><div className="halle-karte" key={label}><span className="muted">{label}</span><strong>{v}</strong></div>)}</div>
 <p className="muted">Restaufwand = geplante Dauer minus erfasste Zeit, mindestens null. Keine Zusage freier Kapazität.</p>
 <HofPlan buehnen={d.buehnen} auftraege={d.auftraege} onChange={state.reload} onOeffnen={a=>nav(`/halle/${a.id}`)}/>
 <h2 className="leitstand-titel">Aufträge</h2>
 <label>Aufträge anzeigen <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="alle">Alle</option><option value="heute">Heute</option><option value="ueber">Termin überzogen</option><option value="fertig">Abholbereit</option></select></label>
 {!liste.length&&<p>Keine passenden Aufträge.</p>}
 <KurzListe key={filter} liste={liste} name="Aufträge" className="leitstand-auftraege">{a=><div className="halle-karte" key={a.id}><h3>{a.fahrzeug?.kennzeichen||a.auftragsnr} · {a.kunde?.anzeigename}</h3><p>{a.kundenwunsch}</p><p>{a.status==='fertig'?'Abholbereit':a.status==='in_arbeit'?'In Arbeit':'Angenommen'} · {a.termin?datumZeit(a.termin):'Ohne Termin'}</p><p>Plan: {stunden(a.soll)} · Ist: {stunden(a.ist)} {a.laeuft?'· Uhr läuft':''}</p>{(a.ueber||a.zeitUeber)&&<p className="hinweis">{a.ueber?'Termin überzogen. ':''}{a.zeitUeber?'Planzeit überschritten.':''}</p>}<Btn onClick={()=>nav(`/halle/${a.id}`)}>Auftrag öffnen</Btn></div>}</KurzListe>
 <section className="halle-karte"><h2>Digitaler Werkstattassistent</h2>
 <p className="muted">Tagesbesprechung zum geladenen Stand · P1 dringend, P2 zeitnah, P3 Dokumentation. Keine automatischen Aktionen.</p>
 {(assistent.unvollstaendig||d.auftraege.length>=MAX_AUFTRAEGE)&&<p className="hinweis">Daten fehlen oder Abfragelimit erreicht. Hinweise können unvollständig sein.</p>}
 <p>{assistent.hinweise.filter(a=>a.prioritaet===1).length} dringende Hinweise · {assistent.hinweise.length} insgesamt</p>
 {!assistent.hinweise.length&&<p>Keine Hinweise aus den verfügbaren Daten; keine Vollständigkeitsgarantie.</p>}
 <KurzListe liste={assistent.hinweise} erste={4} name="Hinweise" className="hinweis-zeilen">{a=><div key={a.id}><p><strong>P{a.prioritaet}</strong> · {a.text}</p><Btn onClick={()=>nav(a.ziel)}>Prüfen</Btn></div>}</KurzListe>
 </section>
 <section className="halle-karte"><h2>Automatische Aufgabenliste</h2><p className="muted">Prüfhinweise zum geladenen Stand, keine automatischen Änderungen. Priorität 1: dringend, 2: Büro, 3: Dokumentation.</p>
 {!aufgaben?<p className="hinweis">Aufgabenstand fehlt. Bitte online aktualisieren.</p>:<><p className="hinweis">Abfrage begrenzt; fehlende Datensätze können Hinweise verfälschen. Vor Bearbeitung Auftrag prüfen.</p>{aufgaben.length===0&&<p>Keine Hinweise in den geladenen Aufträgen.</p>}<KurzListe liste={aufgaben} erste={4} name="Aufgaben" className="hinweis-zeilen">{a=><div key={a.id}><p><strong>P{a.prioritaet} · {a.titel}</strong> · {a.text}</p><Btn onClick={()=>nav(`/halle/${a.auftrag_id}`)}>Auftrag prüfen</Btn></div>}</KurzListe></>}
 </section>
 <section className="halle-karte"><h2>Materialbedarf prüfen</h2><p className="muted">Gesamtbedarf offener Aufträge gegen Lagerbestand. Keine Reservierung; bereits verbaute Teile und offene Bestellungen werden nicht abgezogen.</p>
 {(!material||d.auftraege.length>=MAX_AUFTRAEGE)&&<p className="hinweis">Datenstand unvollständig. Bitte Bestand und Aufträge einzeln prüfen.</p>}
 {material?.length===0&&d.auftraege.length<MAX_AUFTRAEGE&&<p>Keine rechnerische Unterdeckung bei erfassten Lagerartikeln.</p>}
 {material&&<KurzListe liste={material} name="Teile">{b=><div key={b.artikel.id}><strong>{b.artikel.bezeichnung}</strong><p>Bedarf: {b.menge} {b.artikel.einheit} · {b.fehlt===null?'Bestand nicht prüfbar':`Fehlmenge: ${b.fehlt} ${b.artikel.einheit}`} · {b.auftraege.length} Aufträge</p></div>}</KurzListe>}
 {darf('einkauf')&&<Btn onClick={()=>nav('/bestellungen')}>Bestellungen prüfen</Btn>}</section>
 <Automatisierungseditor userId={userId} nav={nav} werte={regelWerte({posten:d.posten,material,aufgaben,retouren:d.retouren,heute:isoDatum(new Date(d.stand))})}/>
 <Klappe titel="Hinweise nach Bereichen (Workflow-Cockpit)"><Workflow daten={{auftraege:k.liste,material,aufgaben,posten:d.posten,fahrzeuge:d.fahrzeuge,wartung:d.wartung,stand:d.stand}} nav={nav}/></Klappe>
 <Klappe titel="Leistung und Szenarien"><PerformancePro orders={k.liste} material={material} nav={nav}/></Klappe>
 <Klappe titel="Assistenz: Rechner und Textentwürfe"><AssistenzPro nav={nav}/></Klappe>
 </>}
 <Klappe titel="Wochenkapazität und Unternehmer-Cockpit"><Kapazitaet/></Klappe></div>
}
/** Auswertungen, die man nicht jeden Morgen braucht: zugeklappt, aber mit Namen sichtbar. Geladen wird erst beim ersten Aufklappen */
function Klappe({titel,children}){
 const [war,setWar]=useState(false)
 return <details className="leitstand-klappe" onToggle={e=>{if(e.currentTarget.open)setWar(true)}}><summary>{titel}</summary>{war&&children}</details>
}
