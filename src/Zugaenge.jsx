import { useEffect, useState } from 'react'
import { supabase, demoMode, devJwt } from './supabase'
import { Badge, Btn, Card, Loading, Table, useAction, useDialog, useLoad } from './ui'
import { datumZeit } from './lib/format'
import { ZweiFaktorEigen } from './ZweiFaktor'
import { STUFEN, leerlaufMinuten, leerlaufSetzen } from './lib/leerlauf'
import { kontenAnzeige, zugangAuswerten } from './lib/zugang'

/** Einstellungen → Zugänge: Konten freischalten und sperren (Migration 054) */
export default function Zugaenge() {
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [stand, setStand] = useState(null)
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
  }, frei ? 'Konto freigeschaltet' : 'Zugang gesperrt')

  const aendern = (name, args, frage, ok) => run(async () => {
    if (frage && !(await dialog.confirm(frage, { ok: 'Ändern' }))) return false
    const { data, error } = await supabase.rpc(name, args)
    if (error) throw new Error(error.message)
    setStand(data)
  }, ok)
  const chef = daten?.chef !== false        // vor Migration 065 darf jedes Konto verwalten
  const mitRollen = daten?.chef !== undefined

  return (
    <Card title="Zugänge und Sicherheit" actions={<Btn className="small" onClick={() => { setStand(null); state.reload() }}>Aktualisieren</Btn>}>
      {daten && !daten.fehlt && !mitRollen && <div className="hinweis">Zwei-Faktor-Anmeldung und Chef-Rechte brauchen Migration 065.</div>}
      {mitRollen && <div style={{ marginBottom: 16 }}>
        {daten.zwei_faktor_pruefbar === false && <div className="fehler">Die Datenbank kann nicht prüfen, wer eine zweite Stufe eingerichtet hat. Sie schützt erst, wenn sie Pflicht ist.</div>}
        <ZweiFaktorEigen onChange={() => { setStand(null); state.reload() }} />
        {chef && <label className="field check" style={{ marginTop: 10 }}><input type="checkbox" checked={!!daten.zwei_faktor_pflicht} disabled={busy}
          onChange={(e) => aendern('zugang_pflicht', { p_an: e.target.checked }, e.target.checked ? 'Zwei-Faktor für alle zur Pflicht machen? Wer sie noch nicht hat, muss sie sofort einrichten.' : 'Pflicht für alle aufheben?', 'Gespeichert')} /><span>Zwei-Faktor ist Pflicht für alle Konten</span></label>}
      </div>}
      <Leerlauf />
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
        <div className="fehler">Die Vorprüfung für Datenbank-Anfragen ist nicht aktiv. Bitte erst 065_schutzebenen.sql und danach 067_datenschutz.sql im Supabase-SQL-Editor erneut ausführen.</div>
      )}
      {daten?.konten && (
        <Table rows={kontenAnzeige(daten.konten)} cols={[
          { key: 'email', label: 'Konto', render: (k) => <>{k.email}{k.ich && <span className="muted"> (du)</span>}</> },
          { key: 'status', label: 'Status', render: (k) => <Badge color={k.freigeschaltet ? 'gruen' : 'gelb'}>{k.freigeschaltet ? 'freigeschaltet' : 'wartet auf Freischaltung'}</Badge> },
          ...(mitRollen ? [
            { key: 'rolle', label: 'Rolle', render: (k) => !k.freigeschaltet ? '–' : chef && !k.ich
              ? <select aria-label={`Rolle von ${k.email}`} value={k.rolle} disabled={busy} onChange={(e) => aendern('zugang_rolle', { p_user: k.id, p_chef: e.target.value === 'chef' }, e.target.value === 'chef' ? `${k.email} zum Chef machen? Das Konto darf dann Zugänge verwalten und die Bankverbindung ändern.` : `${k.email} die Chef-Rechte nehmen?`, 'Rolle geändert')}><option value="mitarbeiter">Mitarbeiter</option><option value="chef">Chef</option></select>
              : k.rolle === 'chef' ? 'Chef' : 'Mitarbeiter' },
            { key: 'zwei_faktor', label: 'Zwei-Faktor', render: (k) => (k.zwei_faktor == null ? '–' : <Badge color={k.zwei_faktor ? 'gruen' : 'gelb'}>{k.zwei_faktor ? 'aktiv' : 'fehlt'}</Badge>) },
          ] : []),
          { key: 'letzte_anmeldung', label: 'Zuletzt angemeldet', render: (k) => (k.letzte_anmeldung ? datumZeit(k.letzte_anmeldung) : '–') },
          { key: 'aktion', label: '', render: (k) => k.ich || !chef ? null : k.freigeschaltet
            ? <span className="actions"><Btn className="small" disabled={busy} onClick={() => aendern('zugang_abmelden', { p_user: k.id }, `${k.email} auf allen Geräten abmelden? Danach ist eine neue Anmeldung nötig.`, 'Überall abgemeldet')}>Abmelden</Btn><Btn className="small" disabled={busy} onClick={() => setzen(k, false)}>Sperren</Btn></span>
            : <Btn className="small" variant="primary" disabled={busy} onClick={() => setzen(k, true)}>Freischalten</Btn> },
        ]} />
      )}
    </Card>
  )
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
    supabase.rpc('zugang_ich').then((r) => lebt && setZ(zugangAuswerten(r)), () => lebt && setZ('frei'))
    // Auch während der Arbeit nachsehen: Sperre und Fernabmeldung sollen nicht erst beim nächsten Start wirken
    let zuletzt = Date.now()
    const nachsehen = () => {
      if (document.hidden || !navigator.onLine || Date.now() - zuletzt < 60000) return
      zuletzt = Date.now()
      supabase.rpc('zugang_ich').then((r) => { const n = zugangAuswerten(r); if (lebt && n !== 'frei') setZ(n) }, () => {})
    }
    const uhr = setInterval(nachsehen, 300000)
    document.addEventListener('visibilitychange', nachsehen)
    return () => { lebt = false; clearInterval(uhr); document.removeEventListener('visibilitychange', nachsehen) }
  }, [aktiv, runde])
  return z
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
