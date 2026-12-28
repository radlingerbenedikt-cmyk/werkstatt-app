import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { Btn, Card, Loading, Page, Stat, Table, useLoad } from '../ui'
import { datum, datumZeit, eur, num } from '../lib/format'
import { LAGER_FILTER, lagerFilter, lagerPlaetze, lagerZahlen } from '../lib/lager'
import { passt } from '../lib/suchtext'
import { useRechte } from '../Rechte'
import Etiketten from '../Etiketten'
import Lagercontrolling from './Lagercontrolling'
import { ART_LABEL, LagerModal } from './Artikel'

const REITER = [['bestand', 'Bestand'], ['bewegungen', 'Zu- und Abgänge'], ['auswertung', 'Auswertung']]

/** Was liegt wo, und wie viel davon? Ware annehmen ist eine eigene Seite, Preise stehen am Artikel */
export default function Lager() {
  const [params, setParams] = useSearchParams(), r = REITER.some(([k]) => k === params.get('r')) ? params.get('r') : 'bestand'
  const nav = useNavigate(), darf = useRechte(), [etikett, setEtikett] = useState(false), [buchen, setBuchen] = useState(null)
  const state = useLoad(() => q(supabase.from('v_lagerbestand').select('*').order('bezeichnung')))
  return (
    <Page title="Lager" sub="Bestand, Lagerplätze und Bewegungen"
      actions={<><Btn onClick={() => setEtikett(true)}>Etiketten</Btn>{darf('lager') && <Btn onClick={() => nav('/inventur')}>Inventur</Btn>}{darf('einkauf') && <Btn onClick={() => nav('/wareneingang')}>Zum Wareneingang</Btn>}</>}>
      <div className="reiter">{REITER.map(([k, l]) => <button key={k} className={r === k ? 'an' : ''} aria-pressed={r === k} onClick={() => setParams(k === 'bestand' ? {} : { r: k })}>{l}</button>)}</div>
      {r === 'bestand' && <Bestand state={state} onBuchen={setBuchen} />}
      {r === 'bewegungen' && <Bewegungen />}
      {r === 'auswertung' && <><Ladenhueter /><Lagercontrolling revision={state.data} /></>}
      {etikett && <Etiketten onClose={() => setEtikett(false)} />}
      {buchen && <LagerModal artikel={buchen} onClose={() => setBuchen(null)} onSaved={state.reload} />}
    </Page>
  )
}

function Bestand({ state, onBuchen }) {
  const darf = useRechte(), [wahl, setWahl] = useState('alle'), [platz, setPlatz] = useState(''), [term, setTerm] = useState('')
  const alle = state.data || [], zahl = lagerZahlen(alle)
  const rows = lagerFilter(alle, wahl).filter((a) => (!platz || String(a.lagerplatz || '').trim() === platz) && passt(term, [a.bezeichnung, a.artikelnr, a.lagerplatz]))
  return <>
    <div className="stats">
      <Stat label="Lagerwert (EK)" value={state.data ? eur(alle.reduce((s, a) => s + Number(a.lagerwert_ek || 0), 0)) : '–'} />
      <Stat label="Artikel mit Bestand" value={state.data ? alle.filter((a) => Number(a.bestand) > 0).length : '–'} />
      <Stat label="Nachbestellen" value={state.data ? zahl.nachbestellen : '–'} color={zahl.nachbestellen ? 'warn' : ''} />
    </div>
    <div className="toolbar">
      <input aria-label="Lager durchsuchen" placeholder="Bezeichnung, Nummer, Platz …" value={term} onChange={(e) => setTerm(e.target.value)} />
      <select aria-label="Lagerplatz" value={platz} onChange={(e) => setPlatz(e.target.value)} style={{ minWidth: 160 }}>
        <option value="">Alle Plätze</option>{lagerPlaetze(alle).map((p) => <option key={p}>{p}</option>)}</select>
    </div>
    <div className="chips" style={{ marginBottom: 14 }}>{LAGER_FILTER.filter(([k]) => k === 'alle' || k === wahl || zahl[k] > 0).map(([k, l]) => <button key={k} type="button" className={`chip ${wahl === k ? 'an' : ''}`} aria-pressed={wahl === k} onClick={() => setWahl(k)}>{l} {zahl[k]}</button>)}</div>
    <Card>
      <Loading state={state} />
      <Table rows={state.data ? rows : null} onRow={onBuchen} empty={alle.length ? 'Nichts passt zu dieser Auswahl' : 'Noch nichts im Lager. Artikel anlegen oder Ware über den Wareneingang buchen.'} cols={[
        { key: 'platz', handy: 'l2', label: 'Platz', sort: (a) => a.lagerplatz, render: (a) => a.lagerplatz ? <b>{a.lagerplatz}</b> : <span className="muted">kein Platz</span> },
        { key: 'bezeichnung', handy: 'l1', label: 'Artikel', sort: (a) => a.bezeichnung, render: (a) => <>{a.bezeichnung}<div className="muted mono" style={{ fontSize: '.8rem' }}>{a.artikelnr}</div></> },
        { key: 'bestand', handy: 'r1', label: 'Bestand', align: 'r', sort: (a) => a.bestand, render: (a) => <b style={{ color: a.nachbestellen || a.bestand < 0 ? 'var(--rot)' : undefined }}>{num(a.bestand)} {a.einheit}</b> },
        { key: 'mindest', handy: 'weg', label: 'Mindestens', align: 'r', render: (a) => Number(a.mindestbestand) ? num(a.mindestbestand) : <span className="muted">–</span> },
        { key: 'wert', handy: 'r2', label: 'Wert EK', align: 'r', sort: (a) => a.lagerwert_ek, render: (a) => eur(a.lagerwert_ek) },
        { key: 'x', handy: 'weg', label: '', align: 'r', render: (a) => <Btn className="small" onClick={(e) => { e.stopPropagation(); onBuchen(a) }}>{darf('lager') ? 'Buchen' : 'Ansehen'}</Btn> },
      ]} />
    </Card>
  </>
}

function Bewegungen() {
  const nav = useNavigate(), darf = useRechte(), [art, setArt] = useState('')
  const state = useLoad(() => {
    let s = supabase.from('lagerbewegung').select('*, artikel(bezeichnung, artikelnr, einheit), rechnung(id, rechnungsnr), wareneingang(id, nummer)')
    if (art) s = s.eq('art', art)
    return q(s.order('id', { ascending: false }).limit(200))
  }, [art])
  return <Card title="Letzte Zu- und Abgänge" actions={<select aria-label="Art der Bewegung" value={art} onChange={(e) => setArt(e.target.value)}><option value="">Alle Arten</option>{Object.entries(ART_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}>
    <Loading state={state} />
    <Table rows={state.data} empty="Noch keine Bewegung" onRow={(b) => (b.wareneingang && darf('einkauf') ? nav(`/wareneingang/${b.wareneingang.id}`) : b.rechnung && darf('rechnungen') ? nav(`/rechnungen/${b.rechnung.id}`) : null)} cols={[
      { key: 'zeit', handy: 'r2', label: 'Zeit', render: (b) => datumZeit(b.erstellt_am) },
      { key: 'artikel', handy: 'l1', label: 'Artikel', render: (b) => b.artikel?.bezeichnung },
      { key: 'art', handy: 'l2', label: 'Art', render: (b) => ART_LABEL[b.art] || b.art },
      { key: 'menge', handy: 'r1', label: 'Menge', align: 'r', render: (b) => <b style={{ color: b.menge > 0 ? 'var(--gruen)' : 'var(--rot)' }}>{b.menge > 0 ? '+' : ''}{num(b.menge)} {b.artikel?.einheit}</b> },
      { key: 'beleg', handy: 'l3', label: 'Beleg', render: (b) => b.rechnung?.rechnungsnr || b.wareneingang?.nummer || b.bemerkung },
    ]} />
    {state.data?.length === 200 && <p className="muted">Hier stehen die letzten 200. Ältere stehen am einzelnen Artikel.</p>}
  </Card>
}

function Ladenhueter() {
  const state = useLoad(() => q(supabase.from('v_ladenhueter').select('*').order('lagerwert_ek', { ascending: false })))
  const l = state.data || []
  return <Card title={`Ladenhüter${l.length ? `: ${l.length} Artikel · ${eur(l.reduce((s, x) => s + Number(x.lagerwert_ek), 0))} gebunden` : ''}`}>
    <Loading state={state} />
    <p className="muted" style={{ marginTop: 0 }}>Seit über 12 Monaten nicht verkauft und seit 6 Monaten nicht nachgekauft. Zurückgeben, im Paket verwenden oder günstig abverkaufen.</p>
    {state.data && <Table rows={l} empty="Keine Ladenhüter" cols={[
      { key: 'bezeichnung', label: 'Artikel', render: (x) => <>{x.bezeichnung}<div className="muted" style={{ fontSize: '.8rem' }}>{x.artikelnr}{x.lagerplatz && ` · ${x.lagerplatz}`}</div></> },
      { key: 'bestand', label: 'Bestand', align: 'r', render: (x) => `${num(x.bestand)} ${x.einheit}` },
      { key: 'wert', label: 'Wert EK', align: 'r', render: (x) => <b>{eur(x.lagerwert_ek)}</b> },
      { key: 'v', label: 'Zuletzt verkauft', render: (x) => (x.letzter_verkauf ? datum(x.letzter_verkauf) : 'nie') },
      { key: 'z', label: 'Zuletzt eingekauft', render: (x) => (x.letzter_zugang ? datum(x.letzter_zugang) : '–') },
    ]} />}
  </Card>
}
