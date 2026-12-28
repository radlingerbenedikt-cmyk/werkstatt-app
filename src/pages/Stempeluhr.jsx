import { passt } from '../lib/suchtext'
import { supabase, q } from '../supabase'
import { Ordnen, OrdnenKnopf, useOrdnung } from '../Ordnen'
import { Btn, Card, Kennzeichen, Loading, Page, useAction, useLoad } from '../ui'
import { useRechte } from '../Rechte'
import { autorName } from '../ChatThread'
import { dauer } from '../ZeitUhr'
import { mitCache, versuche } from '../lib/offline'
import { aufteilen } from '../lib/autos'
import { isoDatum, uhr } from '../lib/format'
import { laufende, minuten, werIstDran } from '../lib/stempel'
import useStempel, { stempelLaden } from '../useStempel'
import { Arbeitstag } from '../Arbeitszeit'
import { useFirma } from '../App'
import { WerArbeitet, useAusstempeln } from '../Stempel'
import ArbeitWahl, { ArbeitFuer, arbeitenLaden } from '../ArbeitWahl'
import { useState } from 'react'

/** Stempeluhr: ein Tipp aufs Auto genügt. Wer umsteigt, wird beim vorigen Auto automatisch ausgestempelt. */
const ARBEITSTAG = { id: 'arbeitstag', name: 'Dein Arbeitstag', g: 12 }
const BLOECKE = [{ id: 'autos', name: 'Woran arbeitest du?', g: 12, fest: true }, { id: 'zeiten', name: 'Deine Zeiten', g: 12 }, { id: 'team', name: 'Wer arbeitet gerade', g: 12 }]

export default function Stempeluhr() {
  const { firma } = useFirma(), mitZeit = !!firma?.arbeitszeit_an
  const ordnung = useOrdnung('stempeluhr', mitZeit ? [ARBEITSTAG, ...BLOECKE] : BLOECKE)   // ausgeschaltet taucht der Block auch beim Umbauen nicht auf
  const s = useStempel(), darf = useRechte(), [auf, setAuf] = useState(null)
  const [run, busy] = useAction()
  const [aus, stoppt] = useAusstempeln()
  const state = useLoad(() => mitCache('stempel-autos', async () => ({ l: await q(supabase.from('auftrag').select('*, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)').in('status', ['angenommen', 'in_arbeit']).order('annahme_am', { ascending: false }).limit(300)) })).then((x) => x.l))
  const mein = laufende(s.liste).find((z) => z.eigen)
  const heute = s.liste.filter((z) => z.eigen)
  const { spalten } = aufteilen(state.data || [])
  const autos = [...spalten.hof, ...spalten.kommt.filter((a) => a.termin && isoDatum(new Date(a.termin)) === isoDatum())]
  const [suche, setSuche] = useState('')
  const andere = [...spalten.kommt, ...spalten.angebot].filter((a) => !autos.includes(a))
  const gezeigt = suche.trim() ? [...autos, ...andere].filter((a) => passt(suche, [a.fahrzeug?.kennzeichen, a.kunde?.anzeigename, a.auftragsnr, a.fahrzeug?.marke, a.fahrzeug?.modell])) : autos
  const beginnt = async (a) => { if (a.status === 'angenommen') await q(supabase.from('auftrag').update({ status: 'in_arbeit' }).eq('id', a.id).eq('status', 'angenommen')) }
  const ein = (a) => run(async () => {
    const r = await versuche('zeit_start', { auftrag_id: a.id, zeit: new Date().toISOString() }, `${a.fahrzeug?.kennzeichen || a.auftragsnr}: Uhr gestartet`)
    if (!r.offline) await beginnt(a)
    await stempelLaden(); state.reload()
  }, `Eingestempelt: ${a.fahrzeug?.kennzeichen || a.auftragsnr}`)

  return (
    <Page title="Stempeluhr" sub="Auf ein Auto einstempeln. Beim Wechsel endet die vorige Zeit von selbst." actions={<OrdnenKnopf o={ordnung} />}>
      <Ordnen o={ordnung} teile={[
        { id: 'arbeitstag', el: mitZeit && <Arbeitstag /> },
        { id: 'autos', el: <Card title="Woran arbeitest du?">
        <Loading state={state} />
        {(andere.length > 0 || autos.length > 6) && <input type="search" aria-label="Auto suchen" placeholder="Kennzeichen, Kunde oder Auftrag suchen" value={suche} onChange={(e) => setSuche(e.target.value)} style={{ marginBottom: 10 }} />}
        <ul className="stempel-liste autos-liste">
          {gezeigt.map((a) => {
            const an = mein?.auftrag_id === a.id, offen = auf === a.id, kz = a.fahrzeug?.kennzeichen || a.auftragsnr, dran = werIstDran(s.liste, a.id, autorName)
            return (
              <li key={a.id} className={an ? 'an' : ''}>
                <span className="woran"><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} /><b className="eine-zeile">{a.kunde?.anzeigename}</b>
                  <small className="eine-zeile">{a.kundenwunsch?.split('\n')[0]}</small>{dran && <small className="dran"><i className="puls" aria-hidden="true" /> {dran}</small>}</span>
                <Btn className="arbeit-auf" aria-expanded={offen} aria-label={`Woran genau: ${kz}`} onClick={() => setAuf(offen ? null : a.id)}>{an && mein.arbeit ? mein.arbeit : 'Woran?'} {offen ? '▴' : '▾'}</Btn>
                {an ? <Btn variant="danger" onClick={() => aus(mein, a)} disabled={stoppt}>■ Ausstempeln</Btn>
                  : <Btn variant={mein ? undefined : 'primary'} onClick={() => ein(a)} disabled={busy} aria-label={`Einstempeln: ${a.fahrzeug?.kennzeichen || a.auftragsnr}`}>▶ {mein ? 'Wechseln' : 'Einstempeln'}</Btn>}
                {offen && <ArbeitWahl auftrag={a} laeuft={an ? mein : null} beginnen={() => beginnt(a)} onChange={() => state.reload()} />}
              </li>
            )
          })}
        </ul>
        {state.data && !gezeigt.length && <p className="muted">{suche.trim() ? 'Kein offener Auftrag dazu gefunden.' : `Kein Auto auf dem Hof und heute kein Termin.${andere.length ? ' Andere Aufträge findest du über die Suche.' : ''}`}</p>}
      </Card> },
        { id: 'zeiten', el: <Card title={`Deine Zeiten heute: ${s.geladen ? dauer(heute.reduce((n, z) => n + minuten(z, s.jetzt), 0)) : '–'}`}>
        {heute.length ? <ul className="zeitliste">{heute.map((z) => <li key={z.id}><span>{uhr(z.start)}–{z.ende ? uhr(z.ende) : 'läuft'} · <a href={`#/auftraege/${z.auftrag_id}`}>{s.auftraege[z.auftrag_id]?.fahrzeug?.kennzeichen || s.auftraege[z.auftrag_id]?.auftragsnr}</a><Zuordnen z={z} /></span><span>{dauer(minuten(z, s.jetzt))}</span></li>)}</ul>
          : <p className="muted" style={{ margin: 0 }}>{s.geladen ? 'Heute noch nichts gestempelt.' : 'Noch nicht geladen.'}</p>}
      </Card> },
        { id: 'team', el: darf('chef') && <WerArbeitet auftraege={state.data || []} alle /> },
      ]} />
    </Page>
  )
}

/** Die Arbeiten kommen erst, wenn jemand zuordnen will */
function Zuordnen({ z }) {
  const [l, setL] = useState(null)
  if (l) return <ArbeitFuer z={z} arbeiten={l} onChange={() => setL(null)} />
  return <> · <button type="button" className="link" onClick={() => arbeitenLaden(z.auftrag_id).then(setL, () => setL([]))}>{z.arbeit || 'Zuordnen'}</button></>
}
