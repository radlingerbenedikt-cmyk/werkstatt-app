import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { Badge, Card, Loading, Page, Stueckweise, useLoad } from '../ui'
import { datum, num } from '../lib/format'
import { besuche, filtern, seitdem } from '../lib/fahrzeughistorie'
import { darf } from '../lib/rechte'

const TEIL = 'id, pos, bezeichnung, menge, einheit, artikel(artikelnr, herstellernr, hersteller, kategorie)'

/** Alle Besuche eines Autos mit Arbeiten, Teilen und Artikelnummern */
export default function Fahrzeughistorie() {
  const { id } = useParams()
  const [suche, setSuche] = useState('')
  const [nurTeile, setNurTeile] = useState(false)
  const state = useLoad(async () => {
    const [f, auftraege, rechnungen] = await Promise.all([
      q(supabase.from('fahrzeug').select('*, kunde(id, anzeigename)').eq('id', id).single()),
      q(supabase.from('auftrag').select(`id, auftragsnr, status, annahme_am, fertig_am, km_stand, kundenwunsch, auftragsposition(${TEIL}, bestellposition(artikelnr))`).eq('fahrzeug_id', id).order('annahme_am', { ascending: false })),
      darf('rechnungen') ? q(supabase.from('rechnung').select(`id, rechnungsnr, typ, auftrag_id, storno_von_id, rechnungsdatum, leistungsdatum, km_stand, rechnungsposition(${TEIL})`).eq('fahrzeug_id', id).eq('status', 'festgeschrieben').order('rechnungsdatum', { ascending: false })) : [],
    ])
    return { f, alle: besuche(auftraege, rechnungen) }
  }, [id])
  if (!state.data) return <Page title="Fahrzeughistorie" back="/kunden"><Loading state={state} /></Page>
  const { f, alle } = state.data, liste = filtern(alle, suche, nurTeile)

  return (
    <Page title={`Historie ${f.kennzeichen || 'ohne Kennzeichen'}`} back={`/kunden/${f.kunde_id}`}
      sub={<>{[[f.marke, f.modell].filter(Boolean).join(' '), f.km_stand != null && `${num(f.km_stand)} km`].filter(Boolean).join(' · ')}{f.kunde && <> · <Link to={`/kunden/${f.kunde_id}`}>{f.kunde.anzeigename}</Link></>}</>}>
      <div className="toolbar breit">
        <input type="search" aria-label="In der Historie suchen" placeholder="Teil, Artikelnummer oder Arbeit …" value={suche} onChange={(e) => setSuche(e.target.value)} />
        <label className="historie-schalter"><input type="checkbox" checked={nurTeile} onChange={(e) => setNurTeile(e.target.checked)} /> nur Teile</label>
      </div>
      {!liste.length && <Card><p className="muted" style={{ margin: 0 }}>{alle.length ? 'Dazu gibt es an diesem Auto keinen Eintrag.' : 'An diesem Auto wurde noch nichts gemacht. Mit dem ersten Auftrag beginnt die Historie.'}</p></Card>}
      <Stueckweise key={`${suche}|${nurTeile}`} liste={liste}>{(b) => { const km = seitdem(f.km_stand, b.km)
        return <Card key={b.key} className="historie">
          <div className="historie-kopf">
            <div><b>{datum(b.wann)}</b>{b.km != null && <> · {num(b.km)} km</>}{km && <span className="muted"> · seitdem {num(km)} km gefahren</span>}</div>
            <div>{b.offen && <Badge color="orange">offen</Badge>} <Link to={b.ziel}>{b.nr}</Link></div>
          </div>
          {b.wunsch && <p className="historie-wunsch">{b.wunsch}</p>}
          {b.positionen.length ? <ul className="historie-teile">{b.positionen.map((p) => <li key={p.id}>
            <span className="menge">{num(p.menge)} {p.einheit}</span>
            <span><span className="text">{p.bezeichnung}</span>{(p.nummern.length > 0 || p.hersteller) && <small className="muted">{p.hersteller && `${p.hersteller} `}{p.nummern.map((n, i) => <span key={n}>{i > 0 && ' · '}<span className="mono">{n}</span></span>)}</small>}</span>
          </li>)}</ul> : <p className="muted" style={{ margin: 0 }}>Keine Arbeiten oder Teile eingetragen.</p>}
        </Card> }}</Stueckweise>
    </Page>
  )
}
