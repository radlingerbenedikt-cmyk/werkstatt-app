import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from './supabase'
import { Badge, Btn, Card, Kennzeichen, Loading, Table, useAction, useLoad } from './ui'
import { datum, num } from './lib/format'
import { bestellpakete, teilebedarf } from './lib/teilebedarf'

const STAND = { lager: ['auf Lager', 'gruen'], entwurf: ['noch nicht verschickt', 'gelb'], unterwegs: ['unterwegs', 'blau'], da: ['geliefert', 'gruen'] }
const wartet = (z) => z.stand !== 'da' && z.stand !== 'lager'

/** Alle Teile für offene Aufträge auf einen Blick: ankreuzen, bestellen, verschicken, Lieferung abwarten */
export default function TeileBedarf() {
  const nav = useNavigate()
  const [run, busy] = useAction()
  const [an, setAn] = useState({}), [wahl, setWahl] = useState({}), [alle, setAlle] = useState(false)
  const state = useLoad(async () => {
    const auftraege = await q(supabase.from('auftrag').select('id, auftragsnr, annahme_am, termin, status, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)').in('status', ['angenommen', 'in_arbeit']))
    const [lieferanten, positionen] = await Promise.all([
      q(supabase.from('lieferant').select('id, name').eq('aktiv', true).order('name')),
      auftraege.length ? q(supabase.from('auftragsposition').select('id, auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, bestellposition_id, wareneingang_position_id, artikel(artikelnr, kategorie, bestandsgefuehrt, lieferant_id)').in('auftrag_id', auftraege.map((a) => a.id))) : [],
    ])
    const posten = [...new Set(positionen.map((p) => p.bestellposition_id).filter(Boolean))]
    const lager = [...new Set(positionen.filter((p) => p.artikel?.bestandsgefuehrt).map((p) => p.artikel_id))]
    const [bestellt, bestand] = await Promise.all([
      posten.length ? q(supabase.from('bestellposition').select('id, bestellung(id, nr, status, bestellt_am, lieferant(name))').in('id', posten)) : [],
      lager.length ? q(supabase.from('v_lagerbestand').select('id, bestand').in('id', lager)) : [],
    ])
    return { auftraege, lieferanten, zeilen: teilebedarf(auftraege, positionen, new Map(bestellt.map((b) => [b.id, b.bestellung])), new Map(bestand.map((b) => [b.id, Number(b.bestand)]))) }
  })
  const { auftraege = [], lieferanten = [], zeilen = [] } = state.data || {}
  const aktiv = useMemo(() => new Set(lieferanten.map((l) => l.id)), [lieferanten])
  // Ein stillgelegter Lieferant im Artikel zählt nicht: dann bitte wählen
  const lieferantFuer = (z) => wahl[z.id] ?? (aktiv.has(z.artikel.lieferant_id) ? z.artikel.lieferant_id : '')
  const gewaehlt = zeilen.filter((z) => z.stand === 'fehlt' && an[z.id])
  const zahl = (s) => zeilen.filter((z) => z.stand === s).length
  const entwuerfe = [...new Map(zeilen.filter((z) => z.stand === 'entwurf').map((z) => [z.bestellung.id, z.bestellung])).values()]
  const gruppen = auftraege.map((a) => ({ a, zeilen: zeilen.filter((z) => z.auftrag_id === a.id && (alle || wartet(z))) })).filter((g) => g.zeilen.length)
    // Fehlende Teile zuerst, darin der früheste Termin
    .sort((x, y) => y.zeilen.some((z) => z.stand === 'fehlt') - x.zeilen.some((z) => z.stand === 'fehlt') || (x.a.termin || x.a.annahme_am).localeCompare(y.a.termin || y.a.annahme_am))

  const bestellen = () => run(async () => {
    const pakete = bestellpakete(gewaehlt, lieferantFuer)
    let fertig = 0
    try {
      for (const p of pakete) { await rpc('auftrag_teile_bestellen', p); fertig++ }
    } catch (e) { throw new Error(`${e.message}${fertig ? ` ${fertig} von ${pakete.length} Bestellungen sind schon angelegt.` : ''}`) } finally { setAn({}); state.reload() }
  }, 'Als Entwurf angelegt. Jetzt noch verschicken.')

  return <>
    <Loading state={state} />
    {state.data && <>
      <ol className="teile-weg" aria-label="Stand der Teile">
        <li><b>{zahl('fehlt')}</b> zu bestellen</li><li><b>{zahl('entwurf')}</b> noch nicht verschickt</li><li><b>{zahl('unterwegs')}</b> unterwegs</li>
      </ol>
      {entwuerfe.length > 0 && <div className="hinweis">Noch nicht beim Händler: {entwuerfe.map((b, i) => <span key={b.id}>{i > 0 && ', '}<a href={`#/bestellungen/${b.id}`}>{b.nr} · {b.lieferant?.name}</a></span>)}. Öffnen und verschicken.</div>}
      <div className="actions" style={{ marginBottom: 12 }}>
        <Btn variant="primary" onClick={bestellen} disabled={busy || !gewaehlt.length}>{gewaehlt.length ? `${gewaehlt.length} ${gewaehlt.length === 1 ? 'Teil' : 'Teile'} bestellen` : 'Teile zum Bestellen ankreuzen'}</Btn>
        <Btn onClick={() => nav('/wareneingang')}>Lieferung ist da</Btn>
        <label className="field check"><input type="checkbox" checked={alle} onChange={(e) => setAlle(e.target.checked)} /><span>Auch vorhandene Teile zeigen</span></label>
      </div>
      {!gruppen.length && <div className="info">Für die offenen Aufträge fehlt kein Teil.</div>}
      {gruppen.map(({ a, zeilen: l }) => (
        <Card key={a.id} title={<><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz="Ohne Fahrzeug" /> {a.kunde?.anzeigename}</>} actions={<a href={`#/auftraege/${a.id}`}>{a.auftragsnr}{a.termin ? ` · Termin ${datum(a.termin)}` : ''}</a>}>
          <Table rows={l} cols={[
            { key: 'x', label: '', handy: 'l1', render: (z) => z.stand === 'fehlt' && <label className="kaestchen"><input type="checkbox" checked={!!an[z.id]} onChange={(e) => setAn({ ...an, [z.id]: e.target.checked })} aria-label={`${z.bezeichnung} für ${a.auftragsnr} bestellen`} /></label> },
            { key: 'b', label: 'Teil', render: (z) => <><b>{z.bezeichnung}</b><div className="muted mono">{z.artikel.artikelnr}</div></> },
            { key: 'm', label: 'Menge', align: 'r', render: (z) => <>{num(z.menge)} {z.einheit}{z.stand === 'fehlt' && z.imLager > 0 && <div className="muted">{num(z.imLager)} auf Lager</div>}</> },
            { key: 's', label: 'Stand', render: (z) => z.stand === 'fehlt'
              ? <select value={lieferantFuer(z)} onChange={(e) => setWahl({ ...wahl, [z.id]: e.target.value })} aria-label={`Lieferant für ${z.bezeichnung}`}><option value="">Lieferant wählen</option>{lieferanten.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
              : <><Badge color={STAND[z.stand][1]}>{STAND[z.stand][0]}</Badge>{z.bestellung && z.stand !== 'da' && <div className="muted"><a href={`#/bestellungen/${z.bestellung.id}`}>{z.bestellung.nr}</a> {z.bestellung.lieferant?.name}{z.bestellung.bestellt_am ? `, seit ${datum(z.bestellung.bestellt_am)}` : ''}</div>}</> },
          ]} />
        </Card>
      ))}
    </>}
  </>
}
