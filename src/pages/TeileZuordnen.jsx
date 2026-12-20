import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { Badge, Btn, Card, Loading, Page, useAction, useLoad } from '../ui'
import { datum, eur } from '../lib/format'

/**
 * Teile aus Lieferscheinen/Rechnungen, die noch keinem Auftrag zugeordnet sind (Migration 058),
 * per Drag & Drop – oder antippen, dann Auftrag antippen – an laufende Aufträge hängen.
 * Positionen mit eindeutiger Fahrgestellnummer werden beim Einlesen schon automatisch zugeordnet.
 */
export default function TeileZuordnen() {
  const nav = useNavigate()
  const [run, busy] = useAction()
  const [gewaehlt, setGewaehlt] = useState(null)   // position_id (Tippen statt Ziehen, z. B. am Tablet)
  const [ueber, setUeber] = useState(null)          // Auftrag, über dem gerade gezogen wird
  const [mengen, setMengen] = useState({})
  const [suche, setSuche] = useState('')

  const state = useLoad(async () => {
    const [teile, auftraege] = await Promise.all([
      rpc('teile_offen'),
      q(supabase.from('auftrag').select('id, auftragsnr, status, termin, kundenwunsch, fahrzeug(kennzeichen, marke, modell, fin), kunde(anzeigename)')
        .in('status', ['angenommen', 'in_arbeit', 'fertig']).order('termin', { ascending: true, nullsFirst: false }).limit(200)),
    ])
    return { teile: Array.isArray(teile) ? teile : [], auftraege }
  }, [])

  const d = state.data
  const teile = useMemo(() => {
    const s = suche.trim().toLowerCase()
    return (d?.teile || []).filter((t) => !s || [t.bezeichnung, t.artikelnr, t.fin, t.lieferant, t.beleg_nr].some((x) => (x || '').toLowerCase().includes(s)))
  }, [d, suche])
  const teil = (id) => d?.teile.find((t) => t.position_id === id)
  const aktiv = teil(gewaehlt)
  const kz = (a) => a?.fahrzeug?.kennzeichen || a?.auftragsnr

  const zuordnen = (positionId, auftrag) => run(async () => {
    const t = teil(positionId)
    if (!t) return
    const menge = Number(String(mengen[positionId] ?? t.rest).replace(',', '.'))
    if (!(menge > 0) || menge > Number(t.rest)) throw new Error(`Menge zwischen 0 und ${t.rest} angeben`)
    await rpc('wareneingang_zuordnen', { p_position: positionId, p_auftrag: auftrag.id, p_menge: menge })
    setGewaehlt(null)
    setMengen((m) => { const n = { ...m }; delete n[positionId]; return n })
    state.reload()
  }, `Zugeordnet zu ${kz(auftrag)}`)

  const insLager = (t) => run(async () => {
    await q(supabase.from('wareneingang_position').update({ fuer_lager: true }).eq('id', t.position_id))
    if (gewaehlt === t.position_id) setGewaehlt(null)
    state.reload()
  }, 'Als Lagerware markiert')

  const ablegen = (e, a) => {
    e.preventDefault()
    setUeber(null)
    const id = e.dataTransfer.getData('text/plain')
    if (id) zuordnen(id, a)
  }

  return (
    <Page title="Teile zuordnen" sub="Teile aus Lieferscheinen und Rechnungen an laufende Aufträge hängen"
      actions={<><Btn onClick={() => nav('/posteingang')}>Posteingang</Btn><Btn onClick={() => state.reload()}>Aktualisieren</Btn></>}>
      {!d ? <Loading state={state} /> : (
        <div className="teile-zuordnen">
          <Card title={`Offene Teile (${teile.length})`}>
            <p className="muted" style={{ marginTop: 0, fontSize: '.84rem' }}>
              Auf einen Auftrag ziehen – oder antippen und dann den Auftrag antippen. Teile mit eindeutiger Fahrgestellnummer sind schon zugeordnet.
            </p>
            <input placeholder="Suchen: Bezeichnung, Nummer, FIN, Lieferant …" value={suche} onChange={(e) => setSuche(e.target.value)} style={{ width: '100%', marginBottom: 10 }} />
            {teile.length === 0 && <div className="muted">Alles zugeordnet ✔</div>}
            {teile.map((t) => {
              const passt = d.auftraege.find((a) => a.id === t.passender_auftrag)
              return (
                <div key={t.position_id} className={`teil-karte ${gewaehlt === t.position_id ? 'gewaehlt' : ''}`} draggable
                  onDragStart={(e) => { e.dataTransfer.setData('text/plain', t.position_id); e.dataTransfer.effectAllowed = 'copy'; setGewaehlt(t.position_id) }}
                  onClick={() => setGewaehlt(gewaehlt === t.position_id ? null : t.position_id)}>
                  <div className="teil-kopf">
                    <b>{t.bezeichnung}</b>
                    <span className="mono">{Number(t.rest) !== Number(t.menge) ? `${t.rest} von ${t.menge}` : t.rest} × {eur(t.ek_netto)}</span>
                  </div>
                  <div className="muted" style={{ fontSize: '.8rem' }}>
                    <span className="mono">{t.artikelnr}</span> · {t.art === 'rechnung' ? 'Rechnung' : 'Lieferschein'} {t.beleg_nr || ''} · {t.lieferant || 'Lieferant ?'} · {datum(t.datum)}
                  </div>
                  {t.fin && <div style={{ fontSize: '.8rem' }}>FIN <span className="mono">{t.fin}</span>{!passt && <Badge color="orange">kein eindeutiger Auftrag</Badge>}</div>}
                  <div className="teil-aktionen" onClick={(e) => e.stopPropagation()}>
                    {Number(t.rest) > 1 && (
                      <label className="muted" style={{ fontSize: '.8rem' }}>Menge{' '}
                        <input value={mengen[t.position_id] ?? t.rest} onChange={(e) => setMengen((m) => ({ ...m, [t.position_id]: e.target.value }))} style={{ width: 56, textAlign: 'right' }} />
                      </label>
                    )}
                    {passt && <Btn className="small" variant="primary" disabled={busy} onClick={() => zuordnen(t.position_id, passt)}>→ {kz(passt)} (FIN passt)</Btn>}
                    <Btn className="small" disabled={busy} onClick={() => insLager(t)}>Lagerware</Btn>
                    <Btn className="small" onClick={() => nav(`/wareneingang/${t.wareneingang_id}`)}>Beleg</Btn>
                  </div>
                </div>
              )
            })}
          </Card>
          <Card title={`Laufende Aufträge (${d.auftraege.length})`}>
            {/* fester Platz, damit die Liste beim Auswählen nicht verrutscht */}
            <p style={{ marginTop: 0, minHeight: '1.5em' }}>{aktiv ? <><b>{aktiv.bezeichnung}</b> – jetzt den Auftrag antippen.</> : <span className="muted">Teil links wählen oder hierher ziehen.</span>}</p>
            {d.auftraege.length === 0 && <div className="muted">Keine offenen Aufträge.</div>}
            {d.auftraege.map((a) => {
              const finPasst = aktiv?.fin && a.fahrzeug?.fin && a.fahrzeug.fin.toUpperCase() === aktiv.fin
              return (
                <button key={a.id} className={`auftrag-ziel ${ueber === a.id ? 'ueber' : ''} ${finPasst ? 'passt' : ''} ${aktiv ? 'bereit' : ''}`}
                  onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; if (ueber !== a.id) setUeber(a.id) }}
                  onDragLeave={() => setUeber((u) => (u === a.id ? null : u))}
                  onDrop={(e) => ablegen(e, a)}
                  onClick={() => (aktiv ? zuordnen(aktiv.position_id, a) : nav(`/auftraege/${a.id}`))}>
                  <div className="teil-kopf">
                    <b>{kz(a)}</b>
                    <span className="muted">{a.auftragsnr} · {{ angenommen: 'angenommen', in_arbeit: 'in Arbeit', fertig: 'fertig' }[a.status]}</span>
                  </div>
                  <span className="muted" style={{ fontSize: '.8rem' }}>
                    {a.kunde?.anzeigename}{a.fahrzeug?.marke ? ` · ${a.fahrzeug.marke} ${a.fahrzeug.modell || ''}` : ''}{a.termin ? ` · ${datum(a.termin)}` : ''}
                  </span>
                  {a.kundenwunsch && <span style={{ fontSize: '.8rem' }}>{a.kundenwunsch.slice(0, 70)}</span>}
                  {finPasst && <Badge color="gruen">FIN passt</Badge>}
                </button>
              )
            })}
          </Card>
        </div>
      )}
    </Page>
  )
}
