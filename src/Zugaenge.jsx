import { useEffect, useState } from 'react'
import { supabase, demoMode, devJwt } from './supabase'
import { Badge, Btn, Card, Loading, NeuVersuchen, Table, lesbar, useAction, useDialog, useLoad } from './ui'
import { datumZeit } from './lib/format'
import { ZweiFaktorEigen } from './ZweiFaktor'
import { PasswortAendern } from './Passwort'
import { RechteWaehlen } from './Rechte'
import { SELBST_PRUEFEN, sicherheitsCheck } from './lib/schutzstand'
import { rechteMerken, rechteText } from './lib/rechte'
import { STUFEN, leerlaufMinuten, leerlaufSetzen } from './lib/leerlauf'
import { TAGE, alsUtc, geraetName, kontenAnzeige, ruht, zeitenText, zugangAuswerten } from './lib/zugang'

/** Einstellungen → Zugänge: Konten freischalten und sperren (Migration 054) */
export default function Zugaenge() {
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [stand, setStand] = useState(null)
  const [wahl, setWahl] = useState(null)
  const state = useLoad(async () => {
    const { data, error } = await supabase.rpc('zugang_liste')
    if (error?.code === 'PGRST202') return { fehlt: true }
    if (error) throw new Error(error.message)
    return data
  })
  const daten = stand || state.data

  if (demoMode || devJwt) {
    return <Card title="Zugänge und Sicherheit"><p className="muted" style={{ margin: 0 }}>In der Demo gibt es keine Benutzerkonten. Mit Supabase schaltest du hier Mitarbeiter frei, vergibst Chef-Rechte und richtest die Zwei-Faktor-Anmeldung ein.</p></Card>
  }

  const setzen = (k, frei) => run(async () => {
    if (!frei && !(await dialog.confirm(`Zugang für ${k.email} sperren? Das Konto kann danach keine Daten mehr sehen.`, { ok: 'Sperren', danger: true }))) return false
    const { data, error } = await supabase.rpc('zugang_setzen', { p_user: k.id, p_frei: frei })
    if (error) throw new Error(error.message)
    setStand(data)
    if (frei) { const n = data.konten?.find((x) => x.id === k.id); if (n?.rechte && n.rolle !== 'chef') setWahl(k.id) }   // neue Konten beginnen ohne Rechte: gleich fragen
  }, frei ? 'Konto freigeschaltet' : 'Zugang gesperrt')

  const aendern = (name, args, frage, ok) => run(async () => {
    if (frage && !(await dialog.confirm(frage, { ok: 'Ändern' }))) return false
    const { data, error } = await supabase.rpc(name, args)
    if (error) throw new Error(error.message)
    setStand(data)
    return true
  }, ok)
  const chef = daten?.chef !== false        // vor Migration 065 darf jedes Konto verwalten
  const mitRollen = daten?.chef !== undefined
  const waehlen = chef && daten?.konten?.find((k) => k.id === wahl && k.freigeschaltet && k.rolle !== 'chef' && k.rechte)

  return (
    <Card title="Zugänge und Sicherheit" actions={<Btn className="small" onClick={() => { setStand(null); state.reload() }}>Aktualisieren</Btn>}>
      {daten && !daten.fehlt && !mitRollen && <div className="hinweis">Zwei-Faktor-Anmeldung und Chef-Rechte brauchen Migration 065.</div>}
      {chef && mitRollen && <SicherheitsCheck zugang={daten} />}
      {mitRollen && <div style={{ marginBottom: 16 }}>
        {daten.zwei_faktor_pruefbar === false && <div className="fehler">Die Datenbank kann nicht prüfen, wer eine zweite Stufe eingerichtet hat. Sie schützt erst, wenn sie Pflicht ist.</div>}
        <ZweiFaktorEigen onChange={() => { setStand(null); state.reload() }} />
        {chef && <label className="field check" style={{ marginTop: 10 }}><input type="checkbox" checked={!!daten.zwei_faktor_pflicht} disabled={busy}
          onChange={(e) => aendern('zugang_pflicht', { p_an: e.target.checked }, e.target.checked ? 'Zwei-Faktor für alle zur Pflicht machen? Wer sie noch nicht hat, muss sie sofort einrichten.' : 'Pflicht für alle aufheben?', 'Gespeichert')} /><span>Zwei-Faktor ist Pflicht für alle Konten</span></label>}
      </div>}
      {chef && daten?.notsperre !== undefined && <Sperren daten={daten} aendern={aendern} busy={busy} />}
      <Leerlauf />
      <PasswortAendern />{' '}
      <Btn className="small" disabled={busy} onClick={() => run(async () => {
        if (!(await dialog.confirm('Dein Konto auf allen Geräten abmelden, auch auf diesem?', { ok: 'Überall abmelden' }))) return false
        const { error } = await supabase.auth.signOut({ scope: 'global' })
        if (error) throw new Error(error.message)
      })}>Alle meine Geräte abmelden</Btn>
      <p className="muted" style={{ marginTop: 0 }}>
        Nur freigeschaltete Konten sehen Daten. Neue Mitarbeiter zuerst in Supabase anlegen (Authentication → Users → Add user), dann hier freischalten.
      </p>
      <Loading state={state} />
      {daten?.fehlt && <div className="hinweis">Die Datenbank-Erweiterung für Zugänge (Migration 054) ist noch nicht eingespielt. Bis dahin darf jedes angemeldete Konto alles.</div>}
      {daten && !daten.fehlt && !daten.vorpruefung_aktiv && (
        <div className="fehler">Die Vorprüfung für Datenbank-Anfragen ist nicht aktiv. Bitte erst 065_schutzebenen.sql und danach 067_datenschutz.sql sowie 069_alarm_grenzen.sql, 070_eigene_pruefung.sql und 073_notsperre_zeiten.sql, zuletzt 096_rechte.sql im Supabase-SQL-Editor erneut ausführen.</div>
      )}
      {chef && (daten?.konten || []).some((k) => ruht(k)) && <div className="hinweis">Seit über 90 Tagen nicht neu angemeldet: {daten.konten.filter((k) => ruht(k)).map((k) => k.email).join(', ')}. Wird der Zugang noch gebraucht? Sonst bitte sperren.</div>}
      {daten?.konten && (
        <Table rows={kontenAnzeige(daten.konten)} cols={[
          { key: 'email', label: 'Konto', handy: 'l1', render: (k) => <>{k.email}{k.ich && <span className="muted"> (du)</span>}</> },
          { key: 'status', label: 'Status', handy: 'r1', render: (k) => <Badge color={k.freigeschaltet ? 'gruen' : 'gelb'}>{k.freigeschaltet ? 'freigeschaltet' : 'wartet auf Freischaltung'}</Badge> },
          ...(mitRollen ? [
            { key: 'rolle', label: 'Rolle', handy: 'l2', render: (k) => !k.freigeschaltet ? '–' : chef && !k.ich
              ? <select aria-label={`Rolle von ${k.email}`} value={k.rolle} disabled={busy} onChange={(e) => aendern('zugang_rolle', { p_user: k.id, p_chef: e.target.value === 'chef' }, e.target.value === 'chef' ? `${k.email} zum Chef machen? Das Konto darf dann Zugänge verwalten und die Bankverbindung ändern.` : `${k.email} die Chef-Rechte nehmen?`, 'Rolle geändert')}><option value="mitarbeiter">Mitarbeiter</option><option value="chef">Chef</option></select>
              : k.rolle === 'chef' ? 'Chef' : 'Mitarbeiter' },
            ...(daten.konten.some((k) => k.rechte) ? [{ key: 'rechte', label: 'Rechte', handy: 'l3', render: (k) => !k.freigeschaltet ? '–' : k.rolle === 'chef' ? 'Alles'
              : <>{rechteText(k.rechte)} {chef && !k.ich && <Btn className="small" disabled={busy} aria-label={`Rechte von ${k.email} ändern`} onClick={() => setWahl(k.id)}>Ändern</Btn>}</> }] : []),
            { key: 'zwei_faktor', label: 'Zwei-Faktor', handy: 'r2', render: (k) => (k.zwei_faktor == null ? '–' : <Badge color={k.zwei_faktor ? 'gruen' : 'gelb'}>{k.zwei_faktor ? 'aktiv' : 'fehlt'}</Badge>) },
          ] : []),
          { key: 'letzte_anmeldung', label: 'Zuletzt angemeldet', handy: 'weg', render: (k) => (k.letzte_anmeldung ? datumZeit(k.letzte_anmeldung) : '–') },
          { key: 'aktion', label: '', handy: 'l4', render: (k) => k.ich || !chef ? null : k.freigeschaltet
            ? <span className="actions"><Btn className="small" disabled={busy} onClick={() => aendern('zugang_abmelden', { p_user: k.id }, `${k.email} auf allen Geräten abmelden? Danach ist eine neue Anmeldung nötig.`, 'Überall abgemeldet')}>Abmelden</Btn><Btn className="small" disabled={busy} onClick={() => setzen(k, false)}>Sperren</Btn></span>
            : <Btn className="small" variant="primary" disabled={busy} onClick={() => setzen(k, true)}>Freischalten</Btn> },
        ]} />
      )}
      {waehlen && <RechteWaehlen key={waehlen.id} konto={waehlen} busy={busy} schliessen={() => setWahl(null)}
        speichern={async (p_rechte) => { if ((await aendern('zugang_rechte', { p_user: waehlen.id, p_rechte }, null, 'Rechte gespeichert')) === true) setWahl(null) }} />}
      {mitRollen && <Geraete />}
      {mitRollen && chef && <Protokoll />}
    </Card>
  )
}

/** Nur für Chefs: Was ist geschützt, was fehlt noch */
function SicherheitsCheck({ zugang }) {
  const s = useLoad(async () => { const { data, error } = await supabase.rpc('sicherung_stand'); return { stand: error ? null : data } })
  if (!s.data) return null
  const punkte = sicherheitsCheck(zugang, s.data.stand), offen = punkte.filter((p) => !p.ok)
  return <details className="sicherheits-check" open={offen.length > 0 || undefined}>
    <summary><b>Sicherheits-Check</b> <Badge color={offen.length ? 'gelb' : 'gruen'}>{offen.length ? `${offen.length} offen` : 'alles in Ordnung'}</Badge></summary>
    <ul>{[...offen, ...punkte.filter((p) => p.ok)].map((p) => <li key={p.text}><b>{p.ok ? '✓ ' : 'Offen: '}</b>{p.text}{!p.ok && <small>{p.tun}</small>}</li>)}</ul>
    <p className="muted">Das kann die App nicht sehen, bitte selbst prüfen:</p>
    <ul>{SELBST_PRUEFEN.map((t) => <li key={t}>{t}</li>)}</ul>
  </details>
}

/** Nur für Chefs: Notsperre und Zugangszeiten der Mitarbeiter (073) */
function Sperren({ daten, aendern, busy }) {
  const [form, setForm] = useState(null)
  const melden = () => window.dispatchEvent(new Event('werkstatt-notsperre'))
  const an = daten.notsperre
  const umschalten = () => aendern('zugang_notsperre', { p_an: !an }, an
    ? 'Notsperre aufheben? Mitarbeiter und Kundenlinks funktionieren dann wieder.'
    : 'Notsperre einschalten? Alle anderen Konten und Geräte werden sofort abgemeldet, Mitarbeiter kommen nicht mehr hinein, Kundenlinks und Terminbuchung sind zu. Chefs können sich neu anmelden.', an ? 'Notsperre aufgehoben' : 'Notsperre ist an').then(melden)
  const speichern = async (f) => { await aendern('zugang_zeiten', f, null, 'Zugangszeiten gespeichert'); setForm(null) }
  return <div className="sperren">
    <div className={an ? 'fehler' : 'sperr-zeile'}>
      <div><b>{an ? 'Notsperre ist an' : 'Notsperre'}</b><div className="muted">{an ? 'Nur Chef-Konten kommen hinein. Ändere jetzt Passwörter und prüfe unten Geräte und Protokoll.' : 'Handy gestohlen oder etwas kommt dir verdächtig vor? Sperrt sofort alle Mitarbeiter und Kundenlinks.'}</div></div>
      <Btn className="small" variant={an ? 'primary' : 'danger'} disabled={busy} onClick={umschalten}>{an ? 'Notsperre aufheben' : 'Alles sperren'}</Btn>
    </div>
    <div className="sperr-zeile">
      <div><b>Zugang für Mitarbeiter</b><div className="muted">{zeitenText(daten)}{daten.zeit_von && '. Chefs immer.'}</div></div>
      <Btn className="small" disabled={busy} onClick={() => setForm(form ? null : { von: daten.zeit_von || '06:00', bis: daten.zeit_bis || '20:00', tage: daten.zeit_tage || [1, 2, 3, 4, 5] })}>Ändern</Btn>
    </div>
    {form && <div className="form" style={{ marginTop: 10 }}>
      <label className="field"><span>Von</span><input type="time" value={form.von} onChange={(e) => setForm({ ...form, von: e.target.value })} /></label>
      <label className="field"><span>Bis</span><input type="time" value={form.bis} onChange={(e) => setForm({ ...form, bis: e.target.value })} /></label>
      <div className="field wide sperr-tage" role="group" aria-label="Tage">{TAGE.map((t, i) => <label key={t}><input type="checkbox" checked={form.tage.includes(i + 1)} onChange={(e) => setForm({ ...form, tage: e.target.checked ? [...form.tage, i + 1] : form.tage.filter((x) => x !== i + 1) })} /> {t}</label>)}</div>
      <div className="actions wide"><Btn className="small" variant="primary" disabled={busy || !form.von || !form.bis || !form.tage.length} onClick={() => speichern({ p_von: form.von, p_bis: form.bis, p_tage: form.tage })}>Speichern</Btn>
        {daten.zeit_von && <Btn className="small" disabled={busy} onClick={() => speichern({ p_von: null, p_bis: null, p_tage: null })}>Keine Einschränkung</Btn>}</div>
    </div>}
  </div>
}

/** Alle angemeldeten Geräte; Mitarbeiter sehen nur die eigenen (069) */
function Geraete() {
  const dialog = useDialog()
  const [run, busy] = useAction()
  const state = useLoad(async () => {
    const { data, error } = await supabase.rpc('sitzungen_liste')
    if (error?.code === 'PGRST202') return null
    if (error) throw new Error(error.message)
    return data
  })
  if (state.error) return <div className="fehler mit-knopf"><span>Geräteliste nicht lesbar: {lesbar(state.error.message)}</span><NeuVersuchen state={state} /></div>
  if (!state.data) return null
  const beenden = (s) => run(async () => {
    if (!(await dialog.confirm(`${geraetName(s.geraet)} (${s.email}) abmelden?`, { ok: 'Abmelden', danger: true }))) return false
    const { error } = await supabase.rpc('sitzung_beenden', { p_id: s.id })
    if (error) throw new Error(error.message)
    state.reload()
  }, 'Gerät abgemeldet')
  return <>
    <h3>Angemeldete Geräte</h3>
    <p className="muted" style={{ marginTop: 0 }}>Kennst du ein Gerät nicht? Abmelden und danach das Passwort ändern.</p>
    <Table rows={state.data} cols={[
      { key: 'geraet', label: 'Gerät', handy: 'l1', render: (s) => <>{geraetName(s.geraet)}{s.dieses && <> <Badge color="gruen">dieses Gerät</Badge></>}</> },
      { key: 'email', label: 'Konto', handy: 'l2' },
      { key: 'seit', label: 'Angemeldet seit', handy: 'l3', render: (s) => datumZeit(alsUtc(s.seit)) },
      { key: 'zuletzt', label: 'Zuletzt aktiv', handy: 'weg', render: (s) => (s.zuletzt ? datumZeit(alsUtc(s.zuletzt)) : '–') },
      { key: 'aktion', label: '', handy: 'r1', render: (s) => (s.dieses ? null : <Btn className="small" disabled={busy} onClick={() => beenden(s)}>Abmelden</Btn>) },
    ]} />
  </>
}

/** Nur für Chefs: was an Zugängen, Bankverbindung und Sicherungen passiert ist (069) */
function Protokoll() {
  const state = useLoad(async () => {
    const { data, error } = await supabase.from('sicherheitsereignis').select('*').order('id', { ascending: false }).limit(50)
    if (['PGRST205', '42P01'].includes(error?.code)) return null
    if (error) throw new Error(error.message)
    return data
  })
  if (state.error) return <div className="fehler mit-knopf"><span>Sicherheitsprotokoll nicht lesbar: {lesbar(state.error.message)}</span><NeuVersuchen state={state} /></div>
  if (!state.data) return null
  return <>
    <h3>Sicherheitsprotokoll</h3>
    {state.data.length ? <Table rows={state.data} cols={[
      { key: 'zeit', label: 'Zeit', handy: 'l2', render: (e) => datumZeit(e.zeit) },
      { key: 'text', label: 'Was', handy: 'l1', render: (e) => <>{e.wichtig && <Badge color="gelb">wichtig</Badge>} {e.text}</> },
      { key: 'benutzer', label: 'Durch', handy: 'r2' },
    ]} /> : <p className="muted">Noch keine Ereignisse.</p>}
  </>
}

/** Abmeldung nach Leerlauf – gilt für dieses Gerät */
function Leerlauf() {
  const [min, setMin] = useState(leerlaufMinuten)
  return <label className="field" style={{ maxWidth: 340, marginBottom: 16 }}><span>Dieses Gerät abmelden nach Leerlauf von</span>
    <select value={min} onChange={(e) => { const m = Number(e.target.value); leerlaufSetzen(m); setMin(m) }}>{STUFEN.map(([m, t]) => <option key={m} value={m}>{t}</option>)}</select></label>
}

/** Prüft nach der Anmeldung, ob das Konto freigeschaltet ist; sonst Hinweis statt App */
export function useZugang(aktiv, runde = 0) {
  const [z, setZ] = useState(aktiv ? 'pruefen' : 'frei')
  useEffect(() => {
    if (!aktiv) return
    let lebt = true
    supabase.rpc('zugang_ich').then((r) => { if (!lebt) return; rechteMerken(r.data?.rechte, r.data?.chef); setZ(zugangAuswerten(r)) }, () => lebt && setZ('frei'))
    // Auch während der Arbeit nachsehen: Sperre und Fernabmeldung sollen nicht erst beim nächsten Start wirken
    let zuletzt = Date.now()
    const nachsehen = () => {
      if (document.hidden || !navigator.onLine || Date.now() - zuletzt < 60000) return
      zuletzt = Date.now()
      supabase.rpc('zugang_ich').then((r) => { const n = zugangAuswerten(r); if (lebt && r.data?.rechte) rechteMerken(r.data.rechte, r.data.chef); if (lebt && n !== 'frei') setZ(n) }, () => {})
    }
    const uhr = setInterval(nachsehen, 300000)
    document.addEventListener('visibilitychange', nachsehen)
    return () => { lebt = false; clearInterval(uhr); document.removeEventListener('visibilitychange', nachsehen) }
  }, [aktiv, runde])
  return z
}

export function Gesperrt({ grund, abmelden }) {
  return (
    <div style={{ maxWidth: 480, margin: '80px auto', padding: 24 }} className="card">
      <h1 style={{ marginTop: 0 }}>{grund === 'zeit' ? 'Außerhalb der Zugangszeiten' : 'Die App ist gesperrt'}</h1>
      <p>{grund === 'zeit' ? 'Dein Konto ist nur zu den Zeiten offen, die dein Chef eingestellt hat.' : 'Der Chef hat aus Sicherheitsgründen alle Zugänge gesperrt. Bitte sprich ihn direkt an.'}</p>
      <div className="actions"><Btn variant="primary" onClick={() => window.location.reload()}>Nochmal prüfen</Btn><Btn onClick={abmelden}>Abmelden</Btn></div>
    </div>
  )
}

export function NichtFreigeschaltet({ email, abmelden }) {
  return (
    <div style={{ maxWidth: 480, margin: '80px auto', padding: 24 }} className="card">
      <h1 style={{ marginTop: 0 }}>Noch nicht freigeschaltet</h1>
      <p>Das Konto <strong>{email}</strong> ist angemeldet, hat aber noch keinen Zugang zu den Werkstattdaten.</p>
      <p className="muted">Bitte einen Kollegen, es unter <strong>Einstellungen → Zugänge</strong> freizuschalten. Danach neu anmelden.</p>
      <Btn onClick={abmelden}>Abmelden</Btn>
    </div>
  )
}
