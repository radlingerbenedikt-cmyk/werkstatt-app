import { useEffect, useState } from 'react'
import { supabase, demoMode, devJwt } from './supabase'
import { Badge, Btn, Card, Loading, Table, useAction, useDialog, useLoad } from './ui'
import { datumZeit } from './lib/format'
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
    return <Card title="Zugänge"><p className="muted" style={{ margin: 0 }}>In der Demo gibt es keine Benutzerkonten. Mit Supabase werden hier Mitarbeiter freigeschaltet.</p></Card>
  }

  const setzen = (k, frei) => run(async () => {
    if (!frei && !(await dialog.confirm(`Zugang für ${k.email} sperren? Das Konto kann danach keine Daten mehr sehen.`, { ok: 'Sperren', danger: true }))) return false
    const { data, error } = await supabase.rpc('zugang_setzen', { p_user: k.id, p_frei: frei })
    if (error) throw new Error(error.message)
    setStand(data)
  }, frei ? 'Konto freigeschaltet' : 'Zugang gesperrt')

  return (
    <Card title="Zugänge" actions={<Btn className="small" onClick={() => { setStand(null); state.reload() }}>Aktualisieren</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>
        Nur freigeschaltete Konten sehen Daten. Neue Mitarbeiter zuerst in Supabase anlegen (Authentication → Users → Add user), dann hier freischalten.
      </p>
      <Loading state={state} />
      {daten?.fehlt && <div className="hinweis">Die Datenbank-Erweiterung für Zugänge (Migration 054) ist noch nicht eingespielt. Bis dahin darf jedes angemeldete Konto alles.</div>}
      {daten && !daten.fehlt && !daten.vorpruefung_aktiv && (
        <div className="fehler">Die Vorprüfung für Datenbank-Anfragen ist nicht aktiv. Bitte Migration 054 im Supabase-SQL-Editor erneut ausführen.</div>
      )}
      {daten?.konten && (
        <Table rows={kontenAnzeige(daten.konten)} cols={[
          { key: 'email', label: 'Konto', render: (k) => <>{k.email}{k.ich && <span className="muted"> (du)</span>}</> },
          { key: 'status', label: 'Status', render: (k) => <Badge color={k.freigeschaltet ? 'gruen' : 'gelb'}>{k.freigeschaltet ? 'freigeschaltet' : 'wartet auf Freischaltung'}</Badge> },
          { key: 'letzte_anmeldung', label: 'Zuletzt angemeldet', render: (k) => (k.letzte_anmeldung ? datumZeit(k.letzte_anmeldung) : '–') },
          { key: 'aktion', label: '', render: (k) => k.ich ? null : k.freigeschaltet
            ? <Btn className="small" disabled={busy} onClick={() => setzen(k, false)}>Sperren</Btn>
            : <Btn className="small" variant="primary" disabled={busy} onClick={() => setzen(k, true)}>Freischalten</Btn> },
        ]} />
      )}
    </Card>
  )
}

/** Prüft nach der Anmeldung, ob das Konto freigeschaltet ist; sonst Hinweis statt App */
export function useZugang(aktiv) {
  const [z, setZ] = useState(aktiv ? 'pruefen' : 'frei')
  useEffect(() => {
    if (!aktiv) return
    let lebt = true
    supabase.rpc('zugang_ich').then((r) => lebt && setZ(zugangAuswerten(r)), () => lebt && setZ('frei'))
    return () => { lebt = false }
  }, [aktiv])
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
