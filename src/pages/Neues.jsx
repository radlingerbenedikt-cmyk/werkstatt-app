import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { Card, Loading, Page, useLoad } from '../ui'
import Icon from '../Icon'
import { neuesAktualisieren } from '../lib/neues'
import { plusTage } from '../lib/kalender'

const ART = { posteingang: 'posteingang', chat: 'chat', team: 'chat', termin: 'plan', freigabe: 'hu', ticket: 'ticket', sicherheit: 'hu', widerruf: 'hu', sicherung: 'import' }
const tagText = (iso) => {
  const d = new Date(iso), t = (x) => x.toLocaleDateString('de-DE')
  return t(d) === t(new Date()) ? 'Heute' : t(d) === t(plusTage(new Date(), -1)) ? 'Gestern' : d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function MeldungZeile({ m, neu }) {
  const nav = useNavigate()
  return (
    <button type="button" className={`neues-zeile ${neu ? 'neu' : ''}`} onClick={() => m.link && nav(m.link.replace(/^#/, ''))}>
      <Icon name={ART[m.art] || 'mahnung'} size={20} />
      <span><b>{m.titel}{neu && <span className="nur-vorlesen"> (neu)</span>}</b>{m.text && <small>{m.text}</small>}</span>
      <time dateTime={m.erstellt_am}>{new Date(m.erstellt_am).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</time>
    </button>
  )
}

export async function meldungenLaden(anzahl) {
  const [liste, z] = await Promise.all([
    q(supabase.from('meldung').select('*').order('id', { ascending: false }).limit(anzahl)),
    rpc('neues_zaehler').catch(() => ({})),
  ])
  return { liste, bis: Number(z.gelesen_bis) || 0 }
}

/** Alles, was zuletzt passiert ist. Beim Öffnen gilt es als gesehen, die Markierung bleibt bis zum nächsten Besuch. */
export default function Neues() {
  const state = useLoad(() => meldungenLaden(100))
  const gemerkt = useRef(false)
  useEffect(() => {
    if (!state.data?.liste.length || gemerkt.current) return
    gemerkt.current = true
    rpc('neues_gelesen', { p_bis: state.data.liste[0].id }).then(neuesAktualisieren).catch(() => {})
  }, [state.data])
  const tage = []
  for (const m of state.data?.liste || []) {
    const t = tagText(m.erstellt_am)
    if (tage.at(-1)?.t !== t) tage.push({ t, l: [] })
    tage.at(-1).l.push(m)
  }
  return (
    <Page title="Neuigkeiten" sub="Was zuletzt passiert ist: E-Mails, Nachrichten, Termine, Freigaben, Tickets">
      <Loading state={state} />
      {state.data && !tage.length && <Card><p className="muted" style={{ margin: 0 }}>Noch nichts passiert. Neue E-Mails, Kundennachrichten und Tickets erscheinen hier.</p></Card>}
      {tage.map((g) => <Card key={g.t} title={g.t}>{g.l.map((m) => <MeldungZeile key={m.id} m={m} neu={m.id > state.data.bis} />)}</Card>)}
    </Page>
  )
}
