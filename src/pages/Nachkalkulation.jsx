import { anzahl } from '../lib/offen'
import { Badge } from '../ui'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { useFirma } from '../App'
import { Card, Loading, Page, Stat, Table, useLoad } from '../ui'
import { datum, eur, isoDatum } from '../lib/format'
import { rentabilitaet } from '../lib/rentabilitaet'
import { dauer } from '../ZeitUhr'

const ZEITRAEUME = [
  ['30', 'Letzte 30 Tage'],
  ['90', 'Letzte 3 Monate'],
  ['365', 'Letzte 12 Monate'],
  ['jahr', 'Dieses Jahr'],
]
const ab = (z) => (z === 'jahr' ? `${isoDatum().slice(0,4)}-01-01` : isoDatum(new Date(Date.now() - Number(z) * 86400000)))

/** Farbe nach Stundenertrag: unter eigenen Kosten rot, unter Stundensatz gelb, sonst grün */
const farbe = (wert, kosten, satz) => (wert == null ? 'var(--line)' : wert < kosten ? 'var(--err)' : wert < satz ? 'var(--warn)' : 'var(--ok)')

function Balken({ wert, kosten, satz }) {
  if (wert == null) return <span className="muted">keine Zeit</span>
  const max = Math.max(satz * 1.6, 1)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}>
      <div className="balken" style={{ width: 80 }}><span style={{ width: `${Math.min(100, (wert / max) * 100)}%`, background: farbe(wert, kosten, satz) }} /></div>
      <b style={{ minWidth: 70, textAlign: 'right' }}>{eur(wert)}<span className="nur-handy">/h</span></b>
    </div>
  )
}

export default function Nachkalkulation() {
  const nav = useNavigate()
  const { firma } = useFirma()
  const [zeitraum, setZeitraum] = useState('90')
  const [sicht, setSicht] = useState('flop')
  const [gruppe, setGruppe] = useState('kunde')
  const [rang, setRang] = useState('top')
  const kosten = Number(firma?.kostensatz_stunde) || 45
  const satz = Number(firma?.stundensatz_netto) || 80
  const state = useLoad(() => q(supabase.from('v_nachkalkulation').select('*').gte('rechnungsdatum', ab(zeitraum)).order('rechnungsdatum', { ascending: false })), [zeitraum])
  const rows = state.data || []

  const zuKurz = (r) => r.ist_minuten > 0 && r.soll_minuten > 0 && r.ist_minuten < r.soll_minuten * 0.1   // Uhr vergessen: verzerrt jeden Schnitt
  const mitZeit = rows.filter((r) => r.ist_minuten > 0 && !zuKurz(r)), kurz = rows.filter(zuKurz).length
  const summe = (k, liste = rows) => liste.reduce((s, r) => s + Number(r[k] || 0), 0)
  const minGesamt = summe('ist_minuten', mitZeit)
  const stundenertrag = minGesamt ? summe('rohertrag', mitZeit) / (minGesamt / 60) : null
  const unterKosten = mitZeit.filter((r) => Number(r.stundenertrag) < kosten)
  const ohneEk = summe('positionen_ohne_ek')

  const gruppen = rentabilitaet(rows, gruppe)
  const ranking = gruppen.filter(g => g.stundenertrag != null).sort((a,b) => rang === 'top' ? b.stundenertrag-a.stundenertrag : a.stundenertrag-b.stundenertrag)
  const unvollstaendig = gruppen.length-ranking.length

  const liste = sicht === 'flop'
    ? [...mitZeit].sort((a, b) => Number(a.stundenertrag) - Number(b.stundenertrag))
    : sicht === 'top' ? [...mitZeit].sort((a, b) => Number(b.stundenertrag) - Number(a.stundenertrag))
      : sicht === 'ohne' ? rows.filter((r) => !r.ist_minuten || zuKurz(r)) : rows

  return (
    <Page title="Nachkalkulation" sub="Was hat sich gelohnt? Erlös minus Material, geteilt durch die gestoppte Zeit."
      actions={<select value={zeitraum} onChange={(e) => setZeitraum(e.target.value)} aria-label="Zeitraum">{ZEITRAEUME.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}>
      <Loading state={state} />
      {state.data && <>
        <div className="stats">
          <Stat label="Ergebnis nach Lohnkosten" value={eur(summe('ergebnis'))} sub={`${anzahl(rows.length, 'Rechnung', 'Rechnungen')} · Kostensatz ${eur(kosten)}/h`} color={summe('ergebnis') >= 0 ? 'gut' : 'warn'} />
          <Stat label="Ø Stundenertrag" value={stundenertrag != null ? eur(stundenertrag) : '–'} sub={`Ziel: Stundensatz ${eur(satz)}`} color={stundenertrag != null && stundenertrag < kosten ? 'warn' : ''} />
          <Stat label="Unter eigenen Kosten" value={String(unterKosten.length)} sub={mitZeit.length ? `${Math.round((unterKosten.length / mitZeit.length) * 100)} % der Aufträge mit Zeit` : ''} color={unterKosten.length ? 'warn' : 'gut'} />
          <Stat label="Zeit erfasst" value={rows.length ? `${Math.round((mitZeit.length / rows.length) * 100)} %` : '–'} sub={`${dauer(minGesamt)} gestoppt`} />
        </div>
        {ohneEk > 0 && <div className="hinweis">{ohneEk} verkaufte Teile ohne Einkaufspreis – dort ist der Materialeinsatz zu niedrig und das Ergebnis zu schön. Einkaufspreise im Artikelstamm pflegen.</div>}
        {rows.length > 0 && mitZeit.length === 0 && <div className="info">Noch keine Arbeitszeiten gestoppt. In der Halle startet die Uhr automatisch mit „Arbeit beginnen“ und stoppt bei „Fertig“.</div>}

        <Card title="Rentabilität nach Kunde, Fahrzeug und Dienstleistung">
          <div className="tabs">
            <button className={gruppe==='kunde'?'aktiv':''} onClick={()=>setGruppe('kunde')}>Kunden</button>
            <button className={gruppe==='dienstleistung'?'aktiv':''} onClick={()=>setGruppe('dienstleistung')}>Dienstleistungen</button>
            <button className={gruppe==='fahrzeug'?'aktiv':''} onClick={()=>setGruppe('fahrzeug')}>Fahrzeuge</button>
          </div>
          <div className="tabs">
            <button className={rang==='top'?'aktiv':''} onClick={()=>setRang('top')}>Beste zuerst</button>
            <button className={rang==='flop'?'aktiv':''} onClick={()=>setRang('flop')}>Schlechteste zuerst</button>
          </div>
          {gruppe==='dienstleistung' && <><p className="muted">Vorläufige Zuordnung nach aktuellem Kundenwunsch. Gemischte und unbekannte Aufträge werden nicht aufgeteilt oder bewertet. Keine historische Leistungsklassifikation.</p><Table rows={gruppen} cols={[{key:'name',label:'Dienstleistung'},{key:'n',label:'Belege'},{key:'umsatz',label:'Netto',render:g=>eur(g.umsatz)},{key:'material',label:'Material',render:g=>eur(g.material)},{key:'rohertrag',label:'Rohertrag',render:g=>eur(g.rohertrag)},{key:'minuten',label:'Erfasste vollständige Zeit',render:g=>dauer(g.minuten)},{key:'stundenertrag',label:'€/h',render:g=>g.stundenertrag==null?'–':eur(g.stundenertrag)}]}/></>}
          <p className="muted">{unvollstaendig} Gruppen ohne belastbare Stundenrate (fehlende Kosten, Zeit, mehrfach abgerechneter Auftrag oder weniger als 2 Stunden). Rohertrag ist kein Gewinn.</p>
          <Table key={gruppe+rang+zeitraum} kurz={10} rows={ranking} empty="Keine ausreichend vollständigen Gruppen" cols={[
            {key:'name',handy:'l1',label:gruppe==='dienstleistung'?'Dienstleistung':gruppe==='kunde'?'Kunde':'Fahrzeug'}, {key:'n',handy:'l2',label:'Belege',align:'r',render:g=><>{g.n}<span className="nur-handy">{g.n === 1 ? ' Beleg' : ' Belege'} · {eur(g.umsatz)} netto</span></>},
            {key:'umsatz',handy:'weg',label:'Netto',align:'r',render:g=>eur(g.umsatz)},
            {key:'rohertrag',handy:'r2',label:'Rohertrag',align:'r',render:g=><><span className="nur-handy">Rohertrag </span>{eur(g.rohertrag)}</>},
            {key:'stundenertrag',handy:'r1',label:'€/h',align:'r',render:g=><b>{eur(g.stundenertrag)}<span className="nur-handy">/h</span></b>}
          ]}/>
        </Card>

        <Card title="Aufträge" actions={
          <div className="tabs">
            {[['flop', 'Schlechteste zuerst'], ['top', 'Beste zuerst'], ['ohne', 'Ohne Zeit'], ['alle', 'Alle']].map(([k, l]) =>
              <button key={k} className={sicht === k ? 'aktiv' : ''} onClick={() => setSicht(k)}>{l}</button>)}
          </div>}>
          <Table key={sicht+zeitraum} kurz={15} rows={liste} onRow={(r) => nav(`/rechnungen/${r.rechnung_id}`)} empty="Keine Rechnungen im Zeitraum" cols={[
            { key: 'rechnungsnr', handy: 'l2', label: 'Rechnung', render: (r) => <><b>{r.rechnungsnr}</b><div className="muted">{datum(r.rechnungsdatum)}</div></> },
            { key: 'kunde', handy: 'l1', label: 'Kunde', render: (r) => <>{r.kunde}<div className="muted">{r.kennzeichen}</div></> },
            { key: 'erloes_netto', handy: 'l3', label: 'Erlös netto', align: 'r', render: (r) => <><span className="nur-handy">Erlös </span>{eur(r.erloes_netto)}<span className="nur-handy"> · Material {eur(r.material_ek)}</span></> },
            { key: 'material_ek', handy: 'weg', label: 'Material', align: 'r', render: (r) => eur(r.material_ek) },
            { key: 'zeit', handy: 'r2', label: 'Zeit ist / berechnet', align: 'r', render: (r) => <>{dauer(r.ist_minuten)}{zuKurz(r) && <> <Badge color="gelb">zu wenig gestempelt</Badge></>}{r.soll_minuten > 0 && <div className="muted"><span className="nur-handy">berechnet </span>{dauer(r.soll_minuten)}</div>}</> },
            { key: 'stundenertrag', handy: 'r3', label: '€ je Stunde', align: 'r', render: (r) => <Balken wert={r.stundenertrag != null ? Number(r.stundenertrag) : null} kosten={kosten} satz={satz} /> },
            { key: 'ergebnis', handy: 'r1', label: 'Ergebnis', align: 'r', render: (r) => <b style={{ color: Number(r.ergebnis) < 0 ? 'var(--rot)' : '' }}>{eur(r.ergebnis)}</b> },
          ]} />
          <p className="muted" style={{ marginBottom: 0, fontSize: '.85rem' }}>
            € je Stunde = (Erlös − Material) ÷ gestoppte Zeit. <span style={{ color: 'var(--ok)' }}>■</span> über Stundensatz ({eur(satz)}) · <span style={{ color: 'var(--warn)' }}>■</span> zwischen Kosten und Stundensatz · <span style={{ color: 'var(--err)' }}>■</span> unter eigenen Kosten ({eur(kosten)}). Kostensatz in den Einstellungen.
          </p>
        </Card>
      </>}
    </Page>
  )
}

/** Kleine Auswertung für einen abgerechneten Auftrag */
export function NachkalkKarte({ auftragId }) {
  const { firma } = useFirma()
  const state = useLoad(() => q(supabase.from('v_nachkalkulation').select('*').eq('auftrag_id', auftragId)), [auftragId])
  const r = state.data?.[0]
  if (!r) return null
  const kosten = Number(firma?.kostensatz_stunde) || 45
  const satz = Number(firma?.stundensatz_netto) || 80
  return (
    <Card title="Nachkalkulation">
      <dl className="kv">
        <dt>Erlös netto</dt><dd>{eur(r.erloes_netto)}</dd>
        <dt>Material (EK)</dt><dd>− {eur(r.material_ek)}</dd>
        <dt>Arbeitszeit</dt><dd>{dauer(r.ist_minuten)}{r.soll_minuten > 0 && <span className="muted"> · berechnet {dauer(r.soll_minuten)}</span>}</dd>
        <dt>Lohnkosten</dt><dd>− {eur(r.lohnkosten)} <span className="muted">({eur(kosten)}/h)</span></dd>
        <dt>Ergebnis</dt><dd><b style={{ color: Number(r.ergebnis) < 0 ? 'var(--rot)' : '' }}>{eur(r.ergebnis)}</b></dd>
        <dt>€ je Stunde</dt><dd><Balken wert={r.stundenertrag != null ? Number(r.stundenertrag) : null} kosten={kosten} satz={satz} /></dd>
      </dl>
    </Card>
  )
}
