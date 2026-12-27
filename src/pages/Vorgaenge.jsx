import { useState } from 'react'
import { AmpelPunkte } from '../Ampel'
import { gesamt, prozess } from '../lib/prozess'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { AeltereLaden, Badge, Btn, Card, FahrzeugZelle, Loading, Page, Table, useLoad } from '../ui'
import { useLive } from '../Fenster'
import { OrdnenFenster, OrdnenKnopf, useOrdnung } from '../Ordnen'
import VorgangsReiter from '../VorgangsReiter'
import { darf } from '../lib/rechte'
import { AUFTRAG_STATUS } from '../lib/daten'
import { datum, eur } from '../lib/format'
import { positionNetto, round2 } from '../lib/steuer'
import { passt } from '../lib/suchtext'
import { ANGEBOT_STATUS, angebotsnr, vorgaenge, vorgangsnr } from '../lib/vorgaenge'

const SPALTEN = [['vorgang', 'Vorgang'], ['kunde', 'Kunde', true], ['fz', 'Fahrzeug'], ['wunsch', 'Arbeit'], ['angebot', 'Angebot'], ['auftrag', 'Auftrag'], ['ablauf', 'Ablauf'], ['rechnung', 'Rechnung'], ['netto', 'Netto']].map(([id, name, fest]) => ({ id, name, fest }))

/** Klassische Vorgangsliste: je Zeile Angebot, Auftrag und Rechnung nebeneinander */
export default function Vorgaenge() {
  const nav = useNavigate(), [params] = useSearchParams(), angebote = params.get('art') === 'angebote'
  const [filter, setFilter] = useState('offen'), [term, setTerm] = useState(''), [max, setMax] = useState(300)
  const mitRechnung = darf('rechnungen'), ordnung = useOrdnung('vorgaenge', SPALTEN)
  useLive(() => state.reload())
  const state = useLoad(async () => {
    const auf = () => supabase.from('auftrag').select('*, kunde(anzeigename, kundennr, mobil, telefon, email), fahrzeug(kennzeichen, marke, modell), fahrzeugcheck(art), freigabe(status, betrag_netto), auftragsposition(menge, einzelpreis_netto, rabatt_prozent)')
    const re = () => supabase.from('rechnung').select('id, auftrag_id, rechnungsnr, typ, status, erstellt_am, zahlungsziel, summe_brutto, summe_netto, storno_von_id, kunde(anzeigename, kundennr), fahrzeug(kennzeichen, marke, modell), zahlung(betrag)')
    const stapel = async (ids, frage) => (await Promise.all(Array.from({ length: Math.ceil(ids.length / 50) }, (_, i) => q(frage(ids.slice(i * 50, i * 50 + 50)))))).flat()
    // Offenes immer ganz, egal wie alt: Gerade die liegen gebliebene Rechnung darf nicht aus der Liste fallen
    const [neueste, offene, neuesteR, entwuerfe, posten] = await Promise.all([
      q(auf().order('annahme_am', { ascending: false }).limit(max)),
      q(auf().in('status', ['angenommen', 'in_arbeit', 'fertig']).order('annahme_am', { ascending: false }).limit(1000)),
      mitRechnung ? q(re().order('erstellt_am', { ascending: false }).limit(max)) : [],
      mitRechnung ? q(re().eq('status', 'entwurf').limit(1000)) : [],
      mitRechnung ? q(supabase.from('v_offene_posten').select('id').limit(1000)) : [],
    ])
    const eins = (...l) => [...new Map(l.flat().map((x) => [x.id, x])).values()]
    let auftraege = eins(neueste, offene), rechnungen = eins(neuesteR, entwuerfe)
    const daR = new Set(rechnungen.map((r) => r.id)); rechnungen = eins(rechnungen, await stapel(posten.map((p) => p.id).filter((id) => !daR.has(id)), (ids) => re().in('id', ids)))
    const da = new Set(auftraege.map((a) => a.id)); auftraege = eins(auftraege, await stapel([...new Set(rechnungen.map((r) => r.auftrag_id).filter((id) => id && !da.has(id)))], (ids) => auf().in('id', ids)))
    return { liste: vorgaenge(auftraege, mitRechnung ? rechnungen : null), anzahl: Math.max(neueste.length, neuesteR.length) }
  }, [max, mitRechnung])

  const grund = (state.data?.liste || []).filter((v) => !angebote || v.auftrag?.angebot)
  const ampel = (v) => (v.auftrag ? prozess(v.auftrag, { checks: v.auftrag.fahrzeugcheck, freigaben: v.auftrag.freigabe, positionen: v.auftrag.auftragsposition }) : [])
  const wahl = (v, k) => k === 'alle' || (k === 'pruefen' ? gesamt(ampel(v)) === 'rot' : offen(v))
  const offen = (v) => (angebote ? v.auftrag.angebot !== 'zugesagt' && v.auftrag.status === 'angenommen' : v.offen)
  const rows = grund.filter((v) => wahl(v, filter))
    .filter((v) => passt(term.trim(), [v.auftrag?.auftragsnr, v.auftrag?.angebot && angebotsnr(v.auftrag), v.rechnung?.rechnungsnr, v.kunde?.anzeigename, v.kunde?.kundennr, v.fahrzeug?.kennzeichen, v.auftrag?.kundenwunsch]))
  const auf = (e, ziel) => { e.stopPropagation(); nav(ziel) }
  const beleg = (ziel, nr, st) => <button type="button" className="vorgang-beleg" onClick={(e) => auf(e, ziel)}>{nr && <span className="mono">{nr}</span>}<Badge color={st.color}>{st.label}</Badge></button>
  const netto = (v) => (v.rechnung ? Number(v.rechnung.summe_netto) : round2((v.auftrag?.auftragsposition || []).reduce((s, p) => s + positionNetto(p), 0)))

  const spalten = (l) => ordnung.liste.filter((x) => !x.weg).map((x) => l.find((c) => c.key === x.id)).filter(Boolean)

  return (
    <Page title="Vorgänge" actions={<>
      <Btn variant={angebote ? 'primary' : undefined} onClick={() => nav('/auftraege?neu=1&angebot=1')}>+ Angebot</Btn>
      <Btn variant={angebote ? undefined : 'primary'} onClick={() => nav('/auftraege?neu=1')}>+ Auftrag</Btn>
      {mitRechnung && <Btn onClick={() => nav('/rechnungen?neu=1')}>+ Rechnung</Btn>}
      <OrdnenKnopf o={ordnung}>Spalten ordnen</OrdnenKnopf>
    </>}>
      <OrdnenFenster o={ordnung} titel="Spalten ordnen" text="Reihenfolge der Spalten am PC. Ohne Haken verschwindet die Spalte." />
      <VorgangsReiter />
      <div className="toolbar">
        <div className="tabs" role="group" aria-label="Auswahl">{[['offen', 'Offene'], ['pruefen', 'Prüfen'], ['alle', 'Alle']].map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} className={filter === k ? 'aktiv' : ''} onClick={() => setFilter(k)}>{l} {state.data && grund.filter((v) => wahl(v, k)).length}</button>)}</div>
        <input aria-label="Vorgänge suchen" placeholder="Nr., Kunde, Kennzeichen, Text …" value={term} onChange={(e) => setTerm(e.target.value)} />
      </div>
      <Card>
        <Loading state={state} />
        <Table rows={state.data ? rows : null} onRow={(v) => nav(v.ziel)}
          empty={term.trim() ? 'Kein Vorgang passt zu dieser Suche' : filter === 'pruefen' ? 'Alles nach Plan: kein Auftrag mit roter Ampel.' : angebote ? 'Gerade ist kein Angebot offen. Neue legst du oben mit „+ Angebot“ an.' : 'Gerade ist nichts offen.'} cols={spalten([
            { key: 'vorgang', handy: 'l4', label: 'Vorgang', render: (v) => <>{v.auftrag && <><span className="nr">{vorgangsnr(v.auftrag)}</span> </>}<span className="muted">{datum(v.datum)}</span></> },
            { key: 'kunde', handy: 'l2', label: 'Kunde', render: (v) => v.kunde?.anzeigename },
            { key: 'fz', handy: 'l1', label: 'Fahrzeug', render: (v) => <FahrzeugZelle f={v.fahrzeug} /> },
            { key: 'wunsch', handy: 'l3', label: 'Arbeit', render: (v) => <span className="muted">{v.auftrag ? v.auftrag.kundenwunsch?.slice(0, 40) : 'ohne Auftrag'}</span> },
            { key: 'angebot', handy: 'r2', label: 'Angebot', render: (v) => v.auftrag?.angebot && beleg(`/auftraege/${v.auftrag.id}`, angebotsnr(v.auftrag), ANGEBOT_STATUS[v.auftrag.angebot] || ANGEBOT_STATUS.offen) },
            { key: 'auftrag', handy: 'r3', label: 'Auftrag', render: (v) => v.auftrag && beleg(`/auftraege/${v.auftrag.id}`, v.auftrag.auftragsnr, AUFTRAG_STATUS[v.auftrag.status]) },
            { key: 'ablauf', handy: 'unten', label: 'Ablauf', render: (v) => <AmpelPunkte l={ampel(v)} /> },
            ...(mitRechnung ? [{ key: 'rechnung', handy: 'r4', label: 'Rechnung', render: (v) => v.rechnung && beleg(`/rechnungen/${v.rechnung.id}`, v.rechnung.rechnungsnr, v.zs) }] : []),
            { key: 'netto', handy: 'r1', label: 'Netto', align: 'r', render: (v) => (v.rechnung || v.auftrag?.auftragsposition?.length ? <span className="betrag">{eur(netto(v))}</span> : <span className="muted" title="Noch keine Positionen">–</span>) },
          ])} />
        <AeltereLaden anzahl={state.data?.anzahl} max={max} setMax={setMax} was="Vorgänge" />
      </Card>
    </Page>
  )
}
