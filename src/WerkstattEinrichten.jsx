import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { Btn, Card, Loading, useAction, useDialog, useLoad } from './ui'
import Selbst from './Selbst'
import { useAendern } from './useAendern'
import { useTeam } from './Team'
import { autorName, teamMerken } from './lib/team'
import { AUFGABEN, PLATZ_ARTEN, PLATZ_VORLAGEN, naechsterName, platzArt, verschieben } from './lib/werkstatt'

const lies = (e, was) => (e?.code === '23505' || /duplicate key|_uidx|_key/.test(e?.message || '') ? new Error(`${was} gibt es schon.`) : e)

function Pfeile({ liste, x, i, bewegen, busy }) {
  return <span className="pfeile"><Btn className="small" disabled={busy || i === 0} aria-label={`${x.name} nach oben`} onClick={() => bewegen(x.id, -1)}>↑</Btn><Btn className="small" disabled={busy || i === liste.length - 1} aria-label={`${x.name} nach unten`} onClick={() => bewegen(x.id, 1)}>↓</Btn></span>
}

/** Bühnen und Arbeitsplätze: frei benennen, ordnen, ausblenden. Steht in Einstellungen und unter Terminplan → Buchung einrichten */
export function Plaetze({ onChange }) {
  const [run, busy] = useAction()
  const dialog = useDialog(), aendern = useAendern()
  const state = useLoad(() => q(supabase.from('hebebuehne').select('*').order('sort').order('name')))
  const l = state.data || [], neueFelder = l.length > 0 && 'typ' in l[0]      // vor Migration 108: nur Name und Art
  const fertig = () => { state.reload(); onChange?.() }
  const setzen = (p, werte) => run(async () => {
    const r = await aendern('hebebuehne', werte, undefined, p).catch((e) => { throw lies(e, `„${werte.name}“`) })
    fertig(); return !!r
  }, 'Gespeichert')
  const anlegen = (typ, art, stamm = typ) => run(async () => {
    const satz = { name: naechsterName(stamm, l), art, sort: Math.max(0, ...l.map((p) => p.sort)) + 1, aktiv: true }
    await q(supabase.from('hebebuehne').insert(neueFelder ? { ...satz, typ } : satz)); fertig()
  }, `${typ} angelegt`)
  const eigene = async () => {
    const t = await dialog.prompt('Wie heißt die Art? Zum Beispiel „Klimaservice“ oder „Motorradbühne“.', { title: 'Eigener Arbeitsplatz', label: 'Bezeichnung', ok: 'Anlegen' })
    if (t?.trim()) anlegen(t.trim().slice(0, 40), 'platz')
  }
  const bewegen = (id, um) => run(async () => { for (const x of verschieben(l, id, um)) await q(supabase.from('hebebuehne').update({ sort: x.sort }).eq('id', x.id)); fertig() })
  const belegt = async (p) => (await q(supabase.from('auftrag').select('id').eq('buehne_id', p.id).in('status', ['angenommen', 'in_arbeit', 'fertig']).limit(100))).length
  const sichtbar = (p, an) => run(async () => {
    const n = an ? 0 : await belegt(p)
    if (n && !(await dialog.confirm(`${n === 1 ? 'Ein offener Auftrag steht' : `${n} offene Aufträge stehen`} noch auf „${p.name}“. Trotzdem ausblenden? Die Autos erscheinen dann unter „ohne Bühne“.`, { ok: 'Ausblenden' }))) return false
    await q(supabase.from('hebebuehne').update({ aktiv: an }).eq('id', p.id)); fertig()
  }, an ? 'Wieder sichtbar' : 'Ausgeblendet')
  return (
    <Card title="Bühnen und Arbeitsplätze">
      <p className="muted" style={{ marginTop: 0 }}>Antippen legt einen Platz an. Namen, Reihenfolge und Hinweise änderst du direkt in der Liste. So stehen sie auch in Halle, Terminplan und Leitstand. Ausgeblendete Plätze bleiben in alten Aufträgen erhalten.</p>
      <div className="chips-wahl" role="group" aria-label="Arbeitsplatz anlegen">
        {PLATZ_VORLAGEN.map(([t, art, stamm]) => <Btn key={t} className="small" disabled={busy || !state.data} onClick={() => anlegen(t, art, stamm)}>+ {t}</Btn>)}
        <Btn className="small" disabled={busy || !state.data} onClick={eigene}>+ Eigener …</Btn>
      </div>
      <Loading state={state} />
      <ul className="einrichten-liste">
        {l.map((p, i) => (
          <li key={p.id} className={p.aktiv ? '' : 'aus'}>
            <Pfeile liste={l} x={p} i={i} bewegen={bewegen} busy={busy} />
            <label className="field"><span>Name</span><Selbst wert={p.name} maxLength={60} speichern={(t) => (t.trim() ? setzen(p, { name: t.trim() }) : false)} /></label>
            {neueFelder && <label className="field"><span>Bezeichnung</span><Selbst wert={platzArt(p)} maxLength={40} list="platz-arten" speichern={(t) => setzen(p, { typ: t.trim() || null })} /></label>}
            {neueFelder && <label className="field"><span>Hinweis</span><Selbst wert={p.hinweis || ''} maxLength={200} placeholder="z. B. bis 3,5 t" speichern={(t) => setzen(p, { hinweis: t.trim() || null })} /></label>}
            <label className="field"><span>Zählt bei Buchungen als</span><select value={p.art} disabled={busy} onChange={(e) => setzen(p, { art: e.target.value })}>{PLATZ_ARTEN.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
            <span className="actions"><Btn className="small" disabled={busy} aria-label={`${p.name} ${p.aktiv ? 'ausblenden' : 'wieder zeigen'}`} onClick={() => sichtbar(p, !p.aktiv)}>{p.aktiv ? 'Ausblenden' : 'Wieder zeigen'}</Btn></span>
          </li>
        ))}
      </ul>
      <datalist id="platz-arten">{PLATZ_VORLAGEN.map(([t]) => <option key={t} value={t} />)}</datalist>
    </Card>
  )
}

/** Mitarbeiter mit Aufgabe und festem Platz, auch ohne eigene Anmeldung (108) */
export function Mitarbeiter() {
  const [run, busy] = useAction()
  const dialog = useDialog(), aendern = useAendern(), team = useTeam()
  const [neu, setNeu] = useState('')
  const state = useLoad(async () => {
    const [l, plaetze] = await Promise.all([supabase.from('werkstatt_mitarbeiter').select('*').order('sort').order('name'), q(supabase.from('hebebuehne').select('id, name, aktiv').order('sort'))])
    if (['PGRST205', '42P01'].includes(l.error?.code)) return { fehlt: true }
    if (l.error) throw new Error(l.error.message)
    return { l: l.data, plaetze }
  })
  const l = state.data?.l || [], plaetze = state.data?.plaetze || []
  const fertig = () => { state.reload(); rpc('team_liste').then(teamMerken).catch(() => {}) }
  const setzen = (m, werte) => run(async () => {
    const r = await aendern('werkstatt_mitarbeiter', werte, undefined, m).catch((e) => { throw lies(e, werte.email ? 'Einen Mitarbeiter zu diesem Konto' : 'Einen Mitarbeiter mit diesem Namen') })
    fertig(); return !!r
  }, 'Gespeichert')
  const anlegen = (name, email = null) => run(async () => {
    const n = name.trim()
    if (n.length < 2 || /[@<>]/.test(n)) throw new Error('Bitte einen Namen mit mindestens 2 Zeichen eingeben, ohne @.')
    await q(supabase.from('werkstatt_mitarbeiter').insert({ name: n.slice(0, 60), email, sort: Math.max(0, ...l.map((m) => m.sort)) + 1 })).catch((e) => { throw lies(e, `„${n}“`) })
    if (!email) setNeu('')
    fertig()
  }, 'Mitarbeiter angelegt')
  const bewegen = (id, um) => run(async () => { for (const x of verschieben(l, id, um)) await q(supabase.from('werkstatt_mitarbeiter').update({ sort: x.sort }).eq('id', x.id)); fertig() })
  const loeschen = (m) => run(async () => {
    if (!(await dialog.confirm(`${m.name} aus der Liste löschen? In alten Aufträgen bleibt der Name stehen. Ein Zugang zur App wird dadurch nicht gesperrt.`, { ok: 'Löschen', danger: true }))) return false
    await q(supabase.from('werkstatt_mitarbeiter').delete().eq('id', m.id)); fertig()
  }, 'Gelöscht')
  if (state.data?.fehlt) return <Card title="Mitarbeiter"><div className="hinweis">Die Mitarbeiterliste braucht Migration 108.</div></Card>
  const ohne = team.team.map((e) => e.toLowerCase()).filter((e) => !l.some((m) => m.email === e))
  return (
    <Card title="Mitarbeiter">
      <p className="muted" style={{ marginTop: 0 }}>Alle, die im Betrieb arbeiten, auch ohne eigene Anmeldung. Die Namen stehen beim Auftrag zur Auswahl und am festen Platz in der Halle. Wer sich anmelden darf und was er sieht, regelst du unter „Sicherheit und Zugänge“.</p>
      <form className="mitarbeiter-neu" onSubmit={(e) => { e.preventDefault(); anlegen(neu) }}>
        <label className="field"><span>Neuer Mitarbeiter</span><input value={neu} maxLength={60} placeholder="Vor- und Nachname" onChange={(e) => setNeu(e.target.value)} /></label>
        <Btn variant="primary" type="submit" disabled={busy || !state.data || neu.trim().length < 2}>Anlegen</Btn>
      </form>
      {ohne.length > 0 && state.data && <div className="chips-wahl" role="group" aria-label="Aus Konten übernehmen"><span className="muted">Aus den Konten:</span>{ohne.map((e) => <Btn key={e} className="small" disabled={busy} onClick={() => anlegen(autorName(e), e)}>+ {autorName(e)}</Btn>)}</div>}
      <Loading state={state} />
      {state.data && !l.length && <p className="muted">Noch niemand eingetragen.</p>}
      <ul className="einrichten-liste">
        {l.map((m, i) => (
          <li key={m.id} className={m.aktiv ? '' : 'aus'}>
            <Pfeile liste={l} x={m} i={i} bewegen={bewegen} busy={busy} />
            <label className="field"><span>Name</span><Selbst wert={m.name} maxLength={60} speichern={(t) => (t.trim() ? setzen(m, { name: t.trim() }) : false)} /></label>
            <label className="field"><span>Aufgabe</span><Selbst wert={m.funktion || ''} maxLength={60} list="mitarbeiter-aufgaben" placeholder="frei wählbar" speichern={(t) => setzen(m, { funktion: t.trim() || null })} /></label>
            <label className="field"><span>Fester Platz</span><select value={m.platz_id || ''} disabled={busy} onChange={(e) => setzen(m, { platz_id: e.target.value || null })}><option value="">keiner</option>{plaetze.filter((p) => p.aktiv || p.id === m.platz_id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="field"><span>Konto</span><select value={m.email || ''} disabled={busy} onChange={(e) => setzen(m, { email: e.target.value || null })}><option value="">ohne Anmeldung</option>{[...new Set([...(m.email ? [m.email] : []), ...ohne])].map((e) => <option key={e} value={e}>{e}</option>)}</select></label>
            <span className="actions"><Btn className="small" disabled={busy} aria-label={`${m.name} ${m.aktiv ? 'ausblenden' : 'wieder zeigen'}`} onClick={() => setzen(m, { aktiv: !m.aktiv })}>{m.aktiv ? 'Ausblenden' : 'Wieder zeigen'}</Btn>
              {!m.aktiv && <Btn className="small" disabled={busy} aria-label={`${m.name} löschen`} onClick={() => loeschen(m)}>Löschen</Btn>}</span>
          </li>
        ))}
      </ul>
      <datalist id="mitarbeiter-aufgaben">{AUFGABEN.map((t) => <option key={t} value={t} />)}</datalist>
    </Card>
  )
}
