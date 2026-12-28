import { useNeu } from '../useNeu'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { Badge, Btn, Field, Loading, Modal, Page, SearchSelect, useAction, useForm, useLoad, useToast } from '../ui'
import { datum, datumZeit, isoDatum } from '../lib/format'
import { kundeText, sucheKunden } from '../lib/daten'
import { neuesAktualisieren } from '../lib/neues'
import { useZiehen } from '../lib/ziehen'
import ZugSchild from '../ZugSchild'
import { autorName, teamText, teamWert } from '../lib/team'
import { TeamVorschlaege, useTeam } from '../Team'
import { useLive } from '../Fenster'
import { T_ART, T_PRIO, T_STATUS, filtern, sortiert, ticketNr, ueberfaellig } from '../lib/tickets'
import { useAendern } from '../useAendern'

const SPALTEN = 'id, nr, titel, beschreibung, art, prioritaet, status, zustaendig, faellig, kunde_id, auftrag_id, erledigt_am, erstellt_am, erstellt_von, kunde(anzeigename), auftrag(auftragsnr)'
/** Erledigte: die der letzten 14 Tage, mit alte = Anzahl auch ältere */
export const ticketsLaden = (alte = 0) => Promise.all([
  q(supabase.from('ticket').select(SPALTEN).neq('status', 'erledigt').order('nr').limit(500)),
  q((alte ? (x) => x : (x) => x.gte('erledigt_am', new Date(Date.now() - 14 * 86400000).toISOString()))(supabase.from('ticket').select(SPALTEN).eq('status', 'erledigt')).order('erledigt_am', { ascending: false }).limit(alte || 50)),
]).then(([a, b]) => [...a, ...b])
const kurz = autorName

export default function Tickets() {
  const [params, setParams] = useSearchParams()
  const [run, busy] = useAction()
  const [text, setText] = useState('')
  const [wer, setWer] = useState('')
  const toast = useToast()
  const [spalte, setSpalte] = useState('neu')   // am Handy eine Spalte auf einmal
  const [alte, setAlte] = useState(0)
  const state = useLoad(() => ticketsLaden(alte), [alte])
  const team = { data: useTeam() }
  useLive(() => state.reload())
  const alle = state.data || []
  const sichtbar = sortiert(filtern(alle, { text, wer, ich: team.data?.ich }))
  const zu = () => setParams({}, { replace: true })
  const neu = () => { state.reload(); neuesAktualisieren().catch(() => {}) }
  const setzen = (id, status) => run(async () => {
    const t = alle.find((x) => x.id === id)
    if (!t || t.status === status) return false
    await q(supabase.from('ticket').update({ status }).eq('id', id))
    neu()
    toast.ok({ text: `Verschoben: ${T_STATUS[status][0]}`, zurueck: () => run(async () => { await q(supabase.from('ticket').update({ status: t.status }).eq('id', id)); neu() }) })
  })
  const [zug, ziehen] = useZiehen((id, ziel) => setzen(id, ziel.id))
  const heute = isoDatum()
  const offen = params.get('id')

  return (
    <Page title="Tickets" sub="Anliegen, Reklamationen und Aufgaben, bis sie erledigt sind" actions={<Btn variant="primary" onClick={() => setParams({ neu: '1' })}>+ Neues Ticket</Btn>}>
      <div className="toolbar">
        <input placeholder="Nummer, Text, Kunde …" aria-label="Tickets durchsuchen" value={text} onChange={(e) => setText(e.target.value)} />
        <select aria-label="Zuständig" value={wer} onChange={(e) => setWer(e.target.value)}><option value="">Alle</option><option value="mir">Mir zugewiesen</option><option value="frei">Noch niemand zuständig</option></select>
      </div>
      <Loading state={state} />
      {state.data && <>
        <div className="ticket-reiter" role="group" aria-label="Status">
          {Object.entries(T_STATUS).map(([k, [n]]) => <button key={k} type="button" data-ziel={k} className={zug?.ziel?.id === k ? 'ueber' : ''} aria-pressed={spalte === k} onClick={() => setSpalte(k)}>{n} <b>{sichtbar.filter((t) => t.status === k).length}</b></button>)}
        </div>
        <div className="ticket-tafel">
          {Object.entries(T_STATUS).map(([k, [n, farbe]]) => {
            const l = sichtbar.filter((t) => t.status === k)
            return (
              <section key={k} data-ziel={k} aria-label={n} className={`ticket-spalte ${spalte === k ? 'aktiv' : ''} ${zug?.ziel?.id === k ? 'ueber' : ''}`}>
                <h2><Badge color={farbe}>{n}</Badge> <span className="muted">{l.length}</span></h2>
                {l.map((t) => (
                  <button key={t.id} type="button" className={`ticket-karte ziehbar p-${t.prioritaet} ${zug?.id === t.id ? 'weg' : ''}`} disabled={busy} onClick={() => setParams({ id: t.id })}
                    onPointerDown={(e) => ziehen(e, t.id, t.titel)}>
                    <span className="ticket-kopf"><span className="mono">{ticketNr(t)}</span>{t.prioritaet !== 'normal' && <Badge color={T_PRIO[t.prioritaet][1]}>{T_PRIO[t.prioritaet][0]}</Badge>}</span>
                    <b>{t.titel}</b>
                    <small>{[T_ART[t.art], t.kunde?.anzeigename].filter(Boolean).join(' · ')}</small>
                    <small className={ueberfaellig(t, heute) ? 'spaet' : ''}>{t.zustaendig ? kurz(t.zustaendig) : 'niemand zuständig'}{t.faellig && ` · bis ${datum(t.faellig)}`}</small>
                  </button>
                ))}
                {!l.length && <p className="muted">{k !== 'erledigt' ? 'Nichts offen' : alte ? 'Nichts gefunden' : 'In den letzten 14 Tagen nichts erledigt'}</p>}
                {k === 'erledigt' && (!alte || alle.filter((t) => t.status === 'erledigt').length >= alte) && <Btn className="small" disabled={state.loading} onClick={() => setAlte(alte ? alte * 4 : 200)}>Ältere erledigte laden</Btn>}
              </section>
            )
          })}
        </div>
      </>}
      <ZugSchild zug={zug} />
      {params.get('neu') && <TicketDialog key="neu" vorgabe={params} team={team.data} onClose={zu} onDone={() => { zu(); neu() }} />}
      {offen && <TicketLaden key={offen} id={offen} team={team.data} onClose={zu} onDone={neu} />}
    </Page>
  )
}

/** Auch ältere erledigte Tickets lassen sich über ihren Link öffnen */
function TicketLaden({ id, team, onClose, onDone }) {
  const state = useLoad(() => q(supabase.from('ticket').select(SPALTEN).eq('id', id)).then((l) => l[0] || null), [id])
  if (state.data) return <TicketDialog ticket={state.data} team={team} onClose={onClose} onDone={() => { state.reload(); onDone() }} />
  return <Modal title="Ticket" onClose={onClose}>{state.loading || state.error ? <Loading state={state} /> : <p>Dieses Ticket gibt es nicht.</p>}</Modal>
}

function TicketDialog({ ticket: t, vorgabe, team, onClose, onDone }) {
  const aendern = useAendern(t), anlegen = useNeu('ticket')
  const [run, busy] = useAction()
  const [f, set, setF] = useForm(t ? { ...t, beschreibung: t.beschreibung || '', zustaendig: teamText(t.zustaendig), faellig: t.faellig || '' }
    : { titel: vorgabe.get('titel') || '', beschreibung: vorgabe.get('text') || '', art: vorgabe.get('art') || 'aufgabe', prioritaet: 'normal', status: 'neu', zustaendig: '', faellig: '', kunde_id: vorgabe.get('kunde'), auftrag_id: vorgabe.get('auftrag') })
  const [kunde, setKunde] = useState(null)
  const bezug = useLoad(async () => {
    const [k, a] = await Promise.all([f.kunde_id ? q(supabase.from('kunde').select('*').eq('id', f.kunde_id)) : [], f.auftrag_id ? q(supabase.from('auftrag').select('id, auftragsnr').eq('id', f.auftrag_id)) : []])
    return { k: k[0], a: a[0] }
  }, [])
  const [kom, setKom] = useState('')
  const verlauf = useLoad(() => (t ? q(supabase.from('ticket_eintrag').select('*').eq('ticket_id', t.id).order('id')) : Promise.resolve([])), [t?.id, t?.status, t?.zustaendig, t?.prioritaet, t?.faellig])
  useEffect(() => { if (t) setF((x) => ({ ...x, status: t.status })) }, [t?.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const satz = () => ({ titel: f.titel.trim(), beschreibung: f.beschreibung.trim() || null, art: f.art, prioritaet: f.prioritaet, status: f.status, zustaendig: teamWert(f.zustaendig) || null, faellig: f.faellig || null, kunde_id: kunde?.id || f.kunde_id || null, auftrag_id: f.auftrag_id || null })
  const kommentar = async () => { if (kom.trim()) { await q(supabase.from('ticket_eintrag').insert({ ticket_id: t.id, text: kom.trim() })); setKom('') } }
  const speichern = () => run(async () => {
    if (!f.titel.trim()) throw new Error('Bitte kurz schreiben, worum es geht')
    if (t) { if (!(await aendern('ticket', satz()))) return false; await kommentar() } else await anlegen(satz())
    onDone(); onClose()
  }, t ? 'Gespeichert' : 'Ticket angelegt')
  const senden = () => run(async () => { await kommentar(); verlauf.reload(); onDone() })
  const k = kunde || bezug.data?.k
  const wahl = (o) => Object.entries(o).map(([id, n]) => <option key={id} value={id}>{Array.isArray(n) ? n[0] : n}</option>)

  return (
    <Modal wide title={t ? `Ticket ${ticketNr(t)}` : 'Neues Ticket'} onClose={onClose} footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>{t ? 'Speichern' : 'Anlegen'}</Btn></>}>
      <div className="form">
        <Field label="Worum geht es?" wide><input value={f.titel} onChange={set('titel')} maxLength={200} autoFocus={!t} placeholder="z. B. Hebebühne 2 verliert Öl" /></Field>
        <Field label="Beschreibung" wide><textarea rows={3} value={f.beschreibung} onChange={set('beschreibung')} maxLength={10000} /></Field>
        <Field label="Status"><select value={f.status} onChange={set('status')}>{wahl(T_STATUS)}</select></Field>
        <Field label="Priorität"><select value={f.prioritaet} onChange={set('prioritaet')}>{wahl(T_PRIO)}</select></Field>
        <Field label="Art"><select value={f.art} onChange={set('art')}>{wahl(T_ART)}</select></Field>
        <Field label="Erledigen bis"><input type="date" value={f.faellig} onChange={set('faellig')} /></Field>
        <div className="field"><span>Zuständig</span>
          <input list="ticket-team" aria-label="Zuständig" value={f.zustaendig} onChange={set('zustaendig')} maxLength={200} placeholder="Name" />
          <TeamVorschlaege id="ticket-team" />
          {team?.ich?.includes('@') && teamWert(f.zustaendig) !== team.ich && <button type="button" className="link" onClick={() => setF((x) => ({ ...x, zustaendig: teamText(team.ich) }))}>Ich übernehme das</button>}
        </div>
        <div className="field"><span>Gehört zu</span>
          {k ? <span><a href={`#/kunden/${k.id}`}>{kundeText(k)}</a>{bezug.data?.a && <> · <a href={`#/auftraege/${bezug.data.a.id}`}>Auftrag {bezug.data.a.auftragsnr}</a></>}</span>
            : <SearchSelect label="Kunde (wenn nötig)" search={sucheKunden} render={kundeText} onSelect={setKunde} />}
        </div>
      </div>
      {t && <>
        <h3>Verlauf</h3>
        <ol className="ticket-verlauf">
          <li><small>{datumZeit(t.erstellt_am)} · {kurz(t.erstellt_von)}</small><span className="muted">Ticket angelegt</span></li>
          {(verlauf.data || []).map((e) => <li key={e.id} className={e.art}><small>{datumZeit(e.erstellt_am)} · {kurz(e.erstellt_von)}</small><span className={e.art === 'aenderung' ? 'muted' : ''}>{e.text}</span></li>)}
        </ol>
        <Field label="Kommentar"><textarea rows={2} value={kom} onChange={(e) => setKom(e.target.value)} maxLength={5000} /></Field>
        <Btn className="small" style={{ marginTop: 8 }} disabled={busy || !kom.trim()} onClick={senden}>Kommentar speichern</Btn>
      </>}
    </Modal>
  )
}
