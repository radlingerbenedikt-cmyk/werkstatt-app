import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { Badge, Btn, Card, Loading, Page, Stueckweise, useLoad } from '../ui'
import { datum, isoDatum, num } from '../lib/format'
import { besuche, filtern, kmImJahr, kmVerlauf, seitdem } from '../lib/fahrzeughistorie'
import { aktuelleWartung, wartungsstatus } from '../lib/wartungsintervall'
import KurzListe from '../KurzListe'
import Etiketten from '../Etiketten'
import { darf } from '../lib/rechte'

const TEIL = 'id, pos, bezeichnung, menge, einheit, artikel(artikelnr, herstellernr, hersteller, kategorie)'

/** Alle Besuche eines Autos mit Arbeiten, Teilen und Artikelnummern */
export default function Fahrzeughistorie() {
  const { id } = useParams(), nav = useNavigate()
  const [etikett, setEtikett] = useState(false)
  const [suche, setSuche] = useState('')
  const [nurTeile, setNurTeile] = useState(false)
  const state = useLoad(async () => {
    const [f, auftraege, rechnungen, wartung] = await Promise.all([
      q(supabase.from('fahrzeug').select('*, kunde(id, anzeigename)').eq('id', id).single()),
      q(supabase.from('auftrag').select(`id, auftragsnr, status, annahme_am, fertig_am, km_stand, kundenwunsch, auftragsposition(${TEIL}, bestellposition(artikelnr))`).eq('fahrzeug_id', id).order('annahme_am', { ascending: false })),
      darf('rechnungen') ? q(supabase.from('rechnung').select(`id, rechnungsnr, typ, auftrag_id, storno_von_id, rechnungsdatum, leistungsdatum, km_stand, rechnungsposition(${TEIL})`).eq('fahrzeug_id', id).eq('status', 'festgeschrieben').order('rechnungsdatum', { ascending: false })) : [],
      q(supabase.from('wartungsintervall').select('id, arbeit, faellig_am, faellig_km, erstellt_am').eq('fahrzeug_id', id)).catch(() => []),
    ])
    return { f, alle: besuche(auftraege, rechnungen), wartung: aktuelleWartung(wartung) }
  }, [id])
  if (!state.data) return <Page title="Fahrzeughistorie" back="/kunden"><Loading state={state} /></Page>
  const { f, alle, wartung } = state.data, liste = filtern(alle, suche, nurTeile)
  const kms = kmVerlauf(alle, f), jahr = kmImJahr(kms)

  return (
    <Page title={`Historie ${f.kennzeichen || 'ohne Kennzeichen'}`} back={`/kunden/${f.kunde_id}`}
      actions={<><Btn onClick={() => setEtikett(true)}>Etikett drucken</Btn>{f.aktiv !== false && <Btn variant="primary" onClick={() => nav(`/checkin?fahrzeug=${f.id}`)}>Check-in</Btn>}</>}
      sub={<>{[[f.marke, f.modell].filter(Boolean).join(' '), f.km_stand != null && `${num(f.km_stand)} km`].filter(Boolean).join(' · ')}{f.kunde && <> · <Link to={`/kunden/${f.kunde_id}`}>{f.kunde.anzeigename}</Link></>}</>}>
      {wartung.length > 0 && <Card title="Nächste Wartung"><ul className="wartung-liste">{wartung.map((w) => { const s = wartungsstatus(w, isoDatum(), f.km_stand, f.km_datum)
        return <li key={w.id}><b>{w.arbeit}</b><span>{[w.faellig_am && datum(w.faellig_am), w.faellig_km != null && `${num(w.faellig_km)} km`].filter(Boolean).join(' oder ')}</span>{/ällig/.test(s) && <Badge color={s === 'Fällig' ? 'red' : 'orange'}>{s}</Badge>}</li> })}</ul></Card>}
      {etikett && <Etiketten fahrzeug={f} onClose={() => setEtikett(false)} onGemerkt={state.reload} />}
      {kms.length > 0 && <Card title="km-Stände">
        {jahr && <p style={{ marginTop: 0 }}>Fährt etwa {num(jahr)} km im Jahr.</p>}
        <KurzListe liste={kms} erste={5} name="km-Stände" className="km-liste">{(x) => <div key={x.tag + x.km + x.nr}><b>{num(x.km)} km</b><span>{datum(x.tag)}</span>{x.ziel ? <Link to={x.ziel}>{x.nr}</Link> : <span className="muted">{x.nr}</span>}{x.weniger && <Badge color="orange">weniger als davor, bitte prüfen</Badge>}</div>}</KurzListe>
      </Card>}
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
