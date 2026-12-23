import { supabase, q, demoMode } from './supabase'
import { Btn, Card, Table, useAction, useLoad } from './ui'
import { datumZeit } from './lib/format'

export const appFehlerLaden = () => (demoMode ? Promise.resolve([]) : q(supabase.rpc('fehler_liste')))

/** Einstellungen: unerwartete Fehler der App auf allen Geräten. Erscheint nur bei Chefs und nur, wenn etwas gemeldet wurde. */
export default function AppFehler() {
  const state = useLoad(appFehlerLaden)
  const [run, busy] = useAction()
  if (!state.data?.length) return null
  const erledigt = (id) => run(async () => { await q(supabase.rpc('fehler_erledigt', { p_id: id })); state.reload() }, 'Abgehakt')
  return (
    <Card title="App-Fehler">
      <p className="muted" style={{ marginTop: 0 }}>Unerwartete Fehler von allen Geräten, ohne Namen und Kennzeichen. Bitte an den Entwickler weitergeben und danach abhaken. Nach 90 Tagen wird gelöscht.</p>
      <Table rows={state.data} cols={[
        { key: 'zuletzt', label: 'Zuletzt', render: (r) => datumZeit(r.zuletzt) },
        { key: 'anzahl', label: 'Wie oft', align: 'r' },
        { key: 'ort', label: 'Wo', render: (r) => <span className="mono" style={{ overflowWrap: 'anywhere' }}>{r.ort}</span> },
        { key: 'meldung', label: 'Meldung', render: (r) => <span style={{ overflowWrap: 'anywhere' }}>{r.meldung}</span> },
        { key: 'geraet', label: 'Gerät', render: (r) => [r.geraet, r.version].filter(Boolean).join(' · ') },
        { key: 'id', label: '', render: (r) => <Btn className="small" disabled={busy} onClick={() => erledigt(r.id)}>Erledigt</Btn> },
      ]} />
    </Card>
  )
}
