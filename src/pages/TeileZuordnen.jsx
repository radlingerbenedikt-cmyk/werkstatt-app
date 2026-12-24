import ZugSchild from '../ZugSchild'
import { useZiehen } from '../lib/ziehen'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { Badge, Btn, Card, Loading, Page, useAction, useLoad, MehrZeigen } from '../ui'
import { datum, eur } from '../lib/format'
import { mengeLesen, mengeSchritt, mengeText, startmenge } from '../lib/teilemenge'

/**
 * Teile aus Lieferscheinen/Rechnungen, die noch keinem Auftrag zugeordnet sind (Migration 058),
 * per Drag & Drop – oder antippen, dann Auftrag antippen – an laufende Aufträge hängen.
 * Positionen mit eindeutiger Fahrgestellnummer werden beim Einlesen schon automatisch zugeordnet.
 */
export default function TeileZuordnen() {
  const nav = useNavigate()
  const [run, busy] = useAction()
  const [gewaehlt, setGewaehlt] = useState(null)   // position_id (Tippen statt Ziehen, z. B. am Tablet)
  const [getippt, setGetippt] = useState(false)     // am Handy dann nur dieses Teil zeigen, Aufträge direkt darunter
  const [mengen, setMengen] = useState({})
  const [suche, setSuche] = useState('')
  const [sucheA, setSucheA] = useState('')
  const [zeigenT, setZeigenT] = useState(20), [zeigenA, setZeigenA] = useState(30)
  const [popup, setPopup] = useState(null)          // letzte Zuordnung: was, wie viel, wohin

  useEffect(() => {
    if (!popup) return
    const t = setTimeout(() => setPopup(null), 10000)
    return () => clearTimeout(t)
  }, [popup])

  const state = useLoad(async () => {
    const [teile, auftraege] = await Promise.all([
      rpc('teile_offen'),
      q(supabase.from('auftrag').select('id, auftragsnr, status, termin, kundenwunsch, fahrzeug(kennzeichen, marke, modell, fin), kunde(anzeigename), auftragsposition(id, bezeichnung, menge, einheit, wareneingang_position_id)')
        .in('status', ['angenommen', 'in_arbeit', 'fertig']).order('termin', { ascending: true, nullsFirst: false }).limit(1000)),
    ])
    return { teile: Array.isArray(teile) ? teile : [], auftraege }
  }, [])

  const d = state.data
  const teile = useMemo(() => {
    const s = suche.trim().toLowerCase()
    return (d?.teile || []).filter((t) => !s || [t.bezeichnung, t.artikelnr, t.fin, t.lieferant, t.beleg_nr].some((x) => (x || '').toLowerCase().includes(s)))
  }, [d, suche])
  const auftraege = useMemo(() => {
    const s = sucheA.trim().toLowerCase()
    return (d?.auftraege || []).filter((a) => !s || [a.auftragsnr, a.kundenwunsch, a.kunde?.anzeigename, a.fahrzeug?.kennzeichen, a.fahrzeug?.marke, a.fahrzeug?.modell].some((x) => (x || '').toLowerCase().includes(s)))
  }, [d, sucheA])
  const teil = (id) => d?.teile.find((t) => t.position_id === id)
  const aktiv = teil(gewaehlt)
  const setMenge = (t, v) => setMengen((m) => ({ ...m, [t.position_id]: v }))
  const passtFin = (a) => aktiv?.fin && a.fahrzeug?.fin && a.fahrzeug.fin.toUpperCase() === aktiv.fin
  const kz = (a) => a?.fahrzeug?.kennzeichen || a?.auftragsnr

  const zuordnen = (positionId, auftrag, feste) => run(async () => {
    const t = teil(positionId)
    if (!t) return false
    const menge = feste ?? mengeLesen(mengen[positionId], t.rest)
    const id = await rpc('wareneingang_zuordnen', { p_position: positionId, p_auftrag: auftrag.id, p_menge: menge })
    const rest = Math.round((Number(t.rest) - menge) * 1000) / 1000
    if (rest <= 0) setGewaehlt(null)   // sonst bleibt das Teil gewählt: gleich den nächsten Auftrag antippen
    setMengen((m) => { const n = { ...m }; delete n[positionId]; return n })
    setPopup({ nr: Date.now(), id, menge, rest, bezeichnung: t.bezeichnung, auftrag })
    state.reload()
  })

  const rueckgaengig = (p) => run(async () => {
    await rpc('zuordnung_verringern', { p_auftragsposition: p.id, p_menge: p.menge })
    setPopup(null)
    state.reload()
  }, 'Zuordnung zurückgenommen')

  const insLager = (t) => run(async () => {
    await q(supabase.from('wareneingang_position').update({ fuer_lager: true }).eq('id', t.position_id))
    if (gewaehlt === t.position_id) setGewaehlt(null)
    state.reload()
  }, 'Als Lagerware markiert')

  const [zug, ziehen] = useZiehen((id, z) => { const a = d?.auftraege.find((x) => x.id === z.id); if (a) zuordnen(id, a) },
    { beginn: (id) => { setGetippt(false); setGewaehlt(id) } })

  return (
    <Page title="Teile zuordnen" sub="Teile aus Lieferscheinen und Rechnungen an laufende Aufträge hängen"
      actions={<><Btn onClick={() => nav('/posteingang')}>Posteingang</Btn><Btn onClick={() => state.reload()}>Aktualisieren</Btn></>}>
      {!d ? <Loading state={state} /> : (
        <div className={`teile-zuordnen ${getippt && aktiv ? 'nur-eins' : ''}`}>
          <Card title={`Offene Teile (${teile.length})`}>
            <p className="muted" style={{ marginTop: 0, fontSize: '.84rem' }}>
              Auf einen Auftrag ziehen, oder antippen und dann den Auftrag antippen. Jedes Mal kommt <b>ein Stück</b> dazu. Teile mit eindeutiger Fahrgestellnummer sind schon zugeordnet.
            </p>
            <input placeholder="Suchen: Bezeichnung, Nummer, FIN, Lieferant …" value={suche} onChange={(e) => setSuche(e.target.value)} style={{ width: '100%', marginBottom: 10 }} />
            {teile.length === 0 && <div className="muted">Alles zugeordnet ✔</div>}
            {teile.filter((t, i) => i < zeigenT || t.position_id === gewaehlt).map((t) => {
              const passt = d.auftraege.find((a) => a.id === t.passender_auftrag)
              return (
                <div key={t.position_id} className={`teil-karte ziehbar ${gewaehlt === t.position_id ? 'gewaehlt' : ''}`}
                  tabIndex={0} role="group" aria-label={`${t.bezeichnung}${gewaehlt === t.position_id ? ', gewählt' : ''}. Enter wählt das Teil, Leertaste hebt es an.`}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' || e.target !== e.currentTarget) return
                    e.preventDefault()
                    const an = gewaehlt !== t.position_id
                    setGetippt(an); setGewaehlt(an ? t.position_id : null)
                    // weiter zum Auftrag: der mit passender Fahrgestellnummer zuerst, sonst der oberste
                    if (an) requestAnimationFrame(() => (document.querySelector('.auftrag-ziel.passt') || document.querySelector('.auftrag-ziel'))?.focus())
                  }}
                  onPointerDown={(e) => ziehen(e, t.position_id, `${mengen[t.position_id] ?? mengeText(startmenge(t.rest))} × ${t.bezeichnung}`)}
                  onClick={(e) => {
                    const el = e.currentTarget, an = gewaehlt !== t.position_id
                    setGetippt(an); setGewaehlt(an ? t.position_id : null)
                    if (window.matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }))
                  }}>
                  <div className="teil-kopf">
                    <b>{t.bezeichnung}</b>
                    <span className="mono">{Number(t.rest) !== Number(t.menge) ? `noch ${mengeText(t.rest)} von ${mengeText(t.menge)}` : mengeText(t.rest)} × {eur(t.ek_netto)}</span>
                  </div>
                  <div className="muted" style={{ fontSize: '.8rem' }}>
                    <span className="mono">{t.artikelnr}</span> · {t.art === 'rechnung' ? 'Rechnung' : 'Lieferschein'} {t.beleg_nr || ''} · {t.lieferant || 'Lieferant ?'} · {datum(t.datum)}
                  </div>
                  {t.fin && <div style={{ fontSize: '.8rem' }}>FIN <span className="mono">{t.fin}</span>{!passt && <Badge color="orange">kein eindeutiger Auftrag</Badge>}</div>}
                  {gewaehlt === t.position_id && getippt && <span className="teil-zurueck">Gewählt. Nochmal antippen zeigt wieder alle Teile.</span>}
                  <div className="teil-aktionen" onClick={(e) => e.stopPropagation()}>
                    {Number(t.rest) > 1 && (
                      <span className="mengenwahl" role="group" aria-label={`Menge je Zuordnung für ${t.bezeichnung}`}>
                        <Btn className="small" aria-label="weniger" onClick={() => setMenge(t, mengeSchritt(mengen[t.position_id], t.rest, -1))}>−</Btn>
                        <input aria-label="Menge" inputMode="decimal" value={mengen[t.position_id] ?? mengeText(startmenge(t.rest))} onChange={(e) => setMenge(t, e.target.value)} />
                        <Btn className="small" aria-label="mehr" onClick={() => setMenge(t, mengeSchritt(mengen[t.position_id], t.rest, 1))}>+</Btn>
                        <Btn className="small" onClick={() => setMenge(t, mengeText(t.rest))}>Alle {mengeText(t.rest)}</Btn>
                      </span>
                    )}
                    {passt && <Btn className="small" variant="primary" disabled={busy} onClick={() => zuordnen(t.position_id, passt, Number(t.rest))}>{mengeText(t.rest)} × → {kz(passt)} ({t.fin ? 'FIN passt' : 'dafür bestellt'})</Btn>}
                    <Btn className="small" disabled={busy} onClick={() => insLager(t)}>Lagerware</Btn>
                    <Btn className="small" onClick={() => nav(`/wareneingang/${t.wareneingang_id}`)}>Beleg</Btn>
                  </div>
                </div>
              )
            })}
            <MehrZeigen anzahl={teile.length} zeigen={zeigenT} setZeigen={setZeigenT} />
          </Card>
          <Card title={`Laufende Aufträge (${d.auftraege.length})`}>
            {/* fester Platz, damit die Liste beim Auswählen nicht verrutscht */}
            <p style={{ marginTop: 0, minHeight: '1.5em' }}>{aktiv ? <><b>{mengen[aktiv.position_id] ?? mengeText(startmenge(aktiv.rest))} × {aktiv.bezeichnung}</b>: jetzt den Auftrag antippen.</> : <span className="muted">Teil links wählen oder hierher ziehen.</span>}</p>
            <input placeholder="Suchen: Kennzeichen, Kunde, Auftrag …" aria-label="Auftrag suchen" value={sucheA} onChange={(e) => setSucheA(e.target.value)} style={{ width: '100%', marginBottom: 10 }} />
            {auftraege.length === 0 && <div className="muted">Keine offenen Aufträge{sucheA && ' zu dieser Suche'}.</div>}
            {/* Der Auftrag zur Fahrgestellnummer steht immer da, auch wenn er weit unten käme */}
            {auftraege.filter((a, i) => i < zeigenA || passtFin(a) || popup?.auftrag.id === a.id).map((a) => {
              const drin = (a.auftragsposition || []).filter((p) => p.wareneingang_position_id)
              const finPasst = passtFin(a)
              return (
                <button key={a.id} className={`auftrag-ziel ${zug?.ziel?.id === a.id ? 'ueber' : ''} ${finPasst ? 'passt' : ''} ${aktiv ? 'bereit' : ''} ${popup?.auftrag.id === a.id ? 'neu' : ''}`}
                  data-ziel={a.id} data-mehrfach=""
                  onKeyDown={(e) => { if (e.key === 'Enter' && e.repeat) e.preventDefault() }}   // Enter vom Auswählen noch gedrückt: nicht gleich zuordnen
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
                  {drin.length > 0 && <span className="teile-drin">{drin.map((p) => <span key={p.id} className={`we-chip ${popup?.id === p.id ? 'neu' : ''}`}>{mengeText(p.menge)} × {p.bezeichnung}</span>)}</span>}
                </button>
              )
            })}
            <MehrZeigen anzahl={auftraege.length} zeigen={zeigenA} setZeigen={setZeigenA} />
          </Card>
        </div>
      )}
      <ZugSchild zug={zug} />
      <div role="status" aria-live="polite">
        {popup && <div className="zuordnung-popup" key={popup.nr}>
          <div>
            <b>{mengeText(popup.menge)} × {popup.bezeichnung}</b>
            <span>hinzugefügt zu <b>{kz(popup.auftrag)}</b>{popup.auftrag.kunde?.anzeigename ? ` · ${popup.auftrag.kunde.anzeigename}` : ''}</span>
            <small>{popup.rest > 0 ? `Noch ${mengeText(popup.rest)} übrig` : 'Alles davon ist zugeordnet'}</small>
          </div>
          <div className="actions">
            <Btn className="small" disabled={busy} onClick={() => rueckgaengig(popup)}>Rückgängig</Btn>
            <Btn className="small" onClick={() => nav(`/auftraege/${popup.auftrag.id}`)}>Auftrag öffnen</Btn>
            <button type="button" className="link" aria-label="Meldung schließen" onClick={() => setPopup(null)}>✕</button>
          </div>
        </div>}
      </div>
    </Page>
  )
}
