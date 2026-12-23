import { useState } from 'react'
import { supabase, q } from './supabase'
import { Btn, Card, useLoad } from './ui'
import { mitCache } from './lib/offline'
import { useScan } from './ScanAnbieter'

export const karteLaden = () => mitCache('speisekarte', async () => ({ l: await q(supabase.from('paket').select('id, nr, name, gruppe').eq('aktiv', true).not('nr', 'is', null).order('nr')) })).then((d) => d.l)

/** „War noch was?“ Zehn-Minuten-Arbeiten, die sonst niemand aufschreibt, mit einem Tipp in den Auftrag */
export default function ZusatzKarte({ auftrag }) {
  const { scan } = useScan()
  const [alle, setAlle] = useState(false), [busy, setBusy] = useState(false)
  const state = useLoad(karteLaden, [])
  const l = (state.data || []).filter((p) => p.gruppe !== 'arbeit')
  if (!l.length) return null
  const nehmen = async (p) => { setBusy(true); await scan(`S-${p.nr}`, auftrag); setBusy(false) }
  return (
    <Card title="War noch was?" className="zusatz-karte">
      <p className="muted">Kleinigkeiten und Mehraufwand gleich mitnehmen, sonst werden sie vergessen.</p>
      <div className="zusatz-knoepfe">
        {(alle ? l : l.slice(0, 6)).map((p) => <button key={p.id} type="button" disabled={busy} onClick={() => nehmen(p)}><b>{p.nr}</b> {p.name}</button>)}
        {l.length > 6 && <Btn onClick={() => setAlle(!alle)}>{alle ? 'Weniger' : `Alle ${l.length} zeigen`}</Btn>}
      </div>
    </Card>
  )
}
