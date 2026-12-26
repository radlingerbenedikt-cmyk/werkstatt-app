import { neuesTicket } from '../lib/tickets'
import { useEffect, useRef, useState } from 'react'
import { useRechte } from '../Rechte'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { Badge, Btn, Card, Loading, Page, SearchSelect, useAction, useLoad } from '../ui'
import { kundeText, sucheKunden } from '../lib/daten'
import { frageAssistent } from '../lib/assistent'
import { Diktat, NachrichtModal } from '../Annahme'
import ChatThread, { autorName } from '../ChatThread'
import ChatLoeschen from '../ChatLoeschen'
import { portalAktiv } from '../lib/kundenlink'

export default function Chat() {
  const [params, setParams] = useSearchParams()
  const reiter = params.get('kunde') ? 'kunden' : params.get('team') ? 'team' : params.get('r') || 'assistent'
  const setReiter = (r) => setParams({ r })
  return (
    <Page title="Chat" sub="Frag die App · schreib Kunden · sprich dich im Team ab">
      <div className="reiter">
        {[['assistent', '🤖 Assistent'], ['kunden', '👤 Kunden'], ['team', '👥 Team']].map(([k, l]) => <button key={k} className={reiter === k ? 'an' : ''} onClick={() => setReiter(k)}>{l}</button>)}
      </div>
      {reiter === 'assistent' && <Assistent />}
      {reiter === 'kunden' && <KundenChats aktiv={params.get('kunde')} waehlen={(id) => setParams(id ? { kunde: id } : { r: 'kunden' })} />}
      {reiter === 'team' && <TeamChats aktiv={params.get('team')} waehlen={(id) => setParams(id ? { team: id } : { r: 'team' })} />}
    </Page>
  )
}

/* ---------- KI-Assistent ---------- */
const BEISPIELE_GELD = ['Wer schuldet mir Geld?', 'Umsatz diesen Monat?']   // nur mit dem Recht „Rechnungen“
const BEISPIELE = ['Welche HU stehen an?', 'Wie viel 5W-30 ist noch da?', 'Was steht heute an?']
function Assistent() {
  const darf = useRechte()
  const nav = useNavigate()
  const [run, busy] = useAction()
  const [verlauf, setVerlauf] = useState(() => { try { return JSON.parse(localStorage.getItem('werkstatt-assistent') || '[]') } catch { return [] } })
  const [text, setText] = useState('')
  const [mail, setMail] = useState(null)
  const box = useRef()
  useEffect(() => {
    try { localStorage.setItem('werkstatt-assistent', JSON.stringify(verlauf.slice(-30))) } catch { /* egal */ }
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [verlauf])

  const fragen = (frage) => run(async () => {
    const f = (frage ?? text).trim()
    if (!f) return
    setText('')
    const vorher = verlauf
    setVerlauf((v) => [...v, { rolle: 'nutzer', text: f }])
    try {
      const r = await frageAssistent(f, vorher.map(({ rolle, text: t }) => ({ rolle, text: t })))
      setVerlauf((v) => [...v, { rolle: 'assistent', text: r.antwort, aktionen: r.aktionen || [], abfragen: r.abfragen || [] }])
    } catch (e) {
      setVerlauf((v) => [...v, { rolle: 'assistent', text: `⚠ ${e.message}`, fehler: true }])
    }
  })
  const aktion = (a) => {
    if (a.art === 'mail') setMail(a)
    else if (a.link) nav(a.link.replace(/^#/, ''))
  }

  return (
    <Card title="Frag die App" actions={verlauf.length > 0 && <Btn className="small" onClick={() => setVerlauf([])}>Neu beginnen</Btn>}>
      <div className="hinweis">Der Assistent nutzt feste, lesende Abfragen. Freie KI-Fragen sind bis zur Sicherheitsfreigabe deaktiviert.</div>
      <div className="chat-verlauf" ref={box} style={{ maxHeight: 460 }}>
        {!verlauf.length && <div className="chat-leer"><div className="muted" style={{ marginBottom: 8 }}>Frag z. B.:</div><div className="chips">{[...(darf('rechnungen') ? BEISPIELE_GELD : []), ...BEISPIELE].map((b) => <button key={b} className="chip" onClick={() => fragen(b)}>{b}</button>)}</div></div>}
        {verlauf.map((m, i) => (
          <div key={i} className={`blase ${m.rolle === 'nutzer' ? 'ich' : 'du'} ${m.fehler ? 'fehler-blase' : ''}`}>
            <div className="blase-text">{m.text}</div>
            {m.aktionen?.length > 0 && <div className="actions" style={{ marginTop: 8 }}>{m.aktionen.map((a, j) => <Btn key={j} className="small" onClick={() => aktion(a)}>{a.art === 'mail' ? '✉ ' : '→ '}{a.beschriftung}</Btn>)}</div>}
            {m.abfragen?.length > 0 && <details className="blase-zeit"><summary>{m.abfragen.length} Datenbankabfrage{m.abfragen.length === 1 ? '' : 'n'}</summary>{m.abfragen.map((x, j) => <pre key={j} className="mono" style={{ whiteSpace: 'pre-wrap', fontSize: '.72rem' }}>{x.sql}{x.fehler ? `\n→ ${x.fehler}` : `\n→ ${x.zeilen} Zeilen`}</pre>)}</details>}
          </div>
        ))}
        {busy && <div className="blase du"><div className="blase-text muted">… denke nach</div></div>}
      </div>
      <form className="chat-eingabe" onSubmit={(e) => { e.preventDefault(); fragen() }}>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Frag etwas zu Kunden, Umsatz, Lager, Aufträgen …" aria-label="Frage"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); fragen() } }} />
        <div className="chat-knoepfe"><Diktat onText={(t) => setText((x) => [x, t].filter(Boolean).join(' '))} /><Btn type="submit" variant="primary" disabled={busy || !text.trim()}>Fragen</Btn></div>
      </form>
      {mail && <NachrichtModal titel={mail.beschriftung} art="assistent" an={mail.an || ''} betreff={mail.betreff || ''} text={mail.text || ''} onClose={() => setMail(null)} />}
    </Card>
  )
}

/* ---------- Kunden-Chats ---------- */
function KundenChats({ aktiv, waehlen }) {
  const [geloescht, setGeloescht] = useState(0)
  const [tick, setTick] = useState(0)
  const [neu, setNeu] = useState(false)
  const state = useLoad(async () => {
    // Die letzten Gespräche und dazu alles Ungelesene, egal wie alt
    const lesen = () => supabase.from('nachricht').select('id, kunde_id, von, text, gelesen_am, erstellt_am, kunde(id, anzeigename, kundennr, email, anrede, vorname, nachname, firmenname, portal_token, portal_bis)').eq('kanal', 'kunde').order('erstellt_am', { ascending: false })
    const [neueste, ungelesen] = await Promise.all([q(lesen().limit(500)), q(lesen().eq('von', 'kunde').is('gelesen_am', null))])
    const da = new Set(neueste.map((x) => x.id))
    const n = [...neueste, ...ungelesen.filter((x) => !da.has(x.id))]
    const m = new Map()
    for (const x of n) {
      if (!m.has(x.kunde_id)) m.set(x.kunde_id, { kunde: x.kunde, letzte: x, ungelesen: 0 })
      if (x.von === 'kunde' && !x.gelesen_am) m.get(x.kunde_id).ungelesen++
    }
    return [...m.values()]
  }, [tick])
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 15000); return () => clearInterval(t) }, [])
  const kunde = useLoad(async () => (aktiv ? q(supabase.from('kunde').select('*').eq('id', aktiv).single()) : null), [aktiv])
  return (
    <div className="chat-layout">
      <Card title="Gespräche" className={aktiv ? 'chat-liste nur-breit' : 'chat-liste'} actions={<Btn className="small" onClick={() => setNeu(!neu)}>+ Neu</Btn>}>
        {neu && <SearchSelect label="Kunde" search={sucheKunden} render={kundeText} onSelect={(k) => { setNeu(false); waehlen(k.id) }} autoFocus />}
        <Loading state={state} />
        {state.data && !state.data.length && !neu && <p className="muted" style={{ margin: 0 }}>Noch keine Gespräche. Kunden schreiben dir über ihr Portal oder bei einer Freigabe.</p>}
        {(state.data || []).map((g) => (
          <button key={g.kunde.id} className={`gespraech ${aktiv === g.kunde.id ? 'an' : ''}`} onClick={() => waehlen(g.kunde.id)}>
            <div className="zeile-zwischen"><b>{g.kunde.anzeigename}</b>{g.ungelesen > 0 && <Badge color="orange">{g.ungelesen}</Badge>}</div>
            <span className="muted">{g.letzte.von === 'werkstatt' ? 'Du: ' : ''}{g.letzte.text.slice(0, 60)}</span>
          </button>
        ))}
      </Card>
      {aktiv && kunde.data?.id !== aktiv && <Card title="Gespräch"><Loading state={kunde} /></Card>}
      {aktiv && kunde.data?.id === aktiv && (
        <Card title={`💬 ${kunde.data.anzeigename}`} actions={<><Btn className="small" onClick={() => waehlen(null)}>← Gespräche</Btn><ChatLoeschen key={aktiv} wahl={{ p_kunde: aktiv }} name={`Chat mit ${kunde.data.anzeigename}`} onFertig={() => { setGeloescht((x) => x + 1); setTick((x) => x + 1) }} /><a className="btn small" href={'#' + neuesTicket({ kunde: kunde.data.id, art: 'anfrage' })}>+ Ticket</a><a className="btn small" href={`#/kunden/${kunde.data.id}`}>Kunde öffnen</a></>}>
          {!portalAktiv(kunde.data) && <div className="hinweis">Der Kunde hat keinen gültigen Portal-Link – schick ihm die Nachricht mit „zusätzlich per E-Mail“, dann bekommt er automatisch einen Link zum Antworten.</div>}
          <ChatThread key={geloescht} kanal="kunde" kunde={kunde.data} onGesendet={() => setTick((x) => x + 1)} />
        </Card>
      )}
    </div>
  )
}

/* ---------- Team-Chats ---------- */
function TeamChats({ aktiv, waehlen }) {
  const [runde, setRunde] = useState(0)
  const state = useLoad(async () => {
    const [n, offen] = await Promise.all([
      q(supabase.from('nachricht').select('auftrag_id, text, autor, erstellt_am').eq('kanal', 'team').order('erstellt_am', { ascending: false }).limit(300)),
      q(supabase.from('auftrag').select('id, auftragsnr, kundenwunsch, fahrzeug(kennzeichen)').in('status', ['angenommen', 'in_arbeit', 'fertig'])),
    ])
    const m = new Map([['allgemein', { id: 'allgemein', titel: '# Allgemein', letzte: null }]])
    for (const x of n) {
      const id = x.auftrag_id || 'allgemein'
      if (!m.has(id)) m.set(id, { id, titel: null, letzte: x })
      else if (!m.get(id).letzte) m.get(id).letzte = x
    }
    for (const a of offen) if (!m.has(a.id)) m.set(a.id, { id: a.id, titel: null, letzte: null })
    const ids = [...m.keys()].filter((k) => k !== 'allgemein')
    const auftraege = ids.length ? await q(supabase.from('auftrag').select('id, auftragsnr, fahrzeug(kennzeichen)').in('id', ids)) : []
    for (const a of auftraege) m.get(a.id).titel = `🔧 ${a.fahrzeug?.kennzeichen || a.auftragsnr}`
    return [...m.values()].sort((a, b) => (a.id === 'allgemein' ? -1 : b.id === 'allgemein' ? 1 : (b.letzte?.erstellt_am || '').localeCompare(a.letzte?.erstellt_am || '')))
  }, [aktiv])
  const t = (state.data || []).find((x) => x.id === aktiv)
  return (
    <div className="chat-layout">
      <Card title="Kanäle" className={aktiv ? 'chat-liste nur-breit' : 'chat-liste'}>
        <Loading state={state} />
        {(state.data || []).map((g) => (
          <button key={g.id} className={`gespraech ${aktiv === g.id ? 'an' : ''}`} onClick={() => waehlen(g.id)}>
            <b>{g.titel}</b><span className="muted">{g.letzte ? `${autorName(g.letzte.autor)}: ${g.letzte.text.slice(0, 50)}` : 'noch nichts'}</span>
          </button>
        ))}
        <p className="muted" style={{ fontSize: '.8rem', marginBottom: 0 }}>Für alle, die in dieser Firma angemeldet sind. Je offenem Auftrag gibt es einen eigenen Kanal.</p>
      </Card>
      {aktiv && (
        <Card title={t?.titel || '# Allgemein'} actions={<><Btn className="small" onClick={() => waehlen(null)}>← Kanäle</Btn><ChatLoeschen key={aktiv} wahl={aktiv === 'allgemein' ? { p_allgemein: true } : { p_auftrag: aktiv }} name={`Team-Chat ${(t?.titel || '# Allgemein').replace(/^\W+/, '')}`} onFertig={() => { setRunde((x) => x + 1); state.reload() }} />{aktiv !== 'allgemein' && <a className="btn small" href={`#/auftraege/${aktiv}`}>Auftrag öffnen</a>}</>}>
          <ChatThread key={runde} kanal="team" auftragId={aktiv === 'allgemein' ? null : aktiv} />
        </Card>
      )}
    </div>
  )
}
