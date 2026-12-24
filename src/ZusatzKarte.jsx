import { useState } from 'react'
import { supabase, q } from './supabase'
import { Btn, Card, useLoad } from './ui'
import { mitCache } from './lib/offline'
import { useScan } from './ScanAnbieter'
import { ohneZusatz } from './lib/speisekarte'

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

/** Fertig gemeldet, aber keine Kleinigkeit aufgeschrieben: einmal daran erinnern. Hält nichts auf */
export function ZusatzHinweis({ auftrag, positionen, onZeigen }) {
  const merk = `zusatz-${auftrag.id}`
  const [weg, setWeg] = useState(() => { try { return !!sessionStorage.getItem(merk) } catch { return false } })
  const state = useLoad(karteLaden, [])
  if (weg || auftrag.status !== 'fertig' || !ohneZusatz(state.data || [], positionen)) return null
  const nichts = () => { try { sessionStorage.setItem(merk, '1') } catch { /* dann eben nur jetzt */ } setWeg(true) }
  const zeigen = () => { onZeigen?.(); setTimeout(() => document.querySelector('.zusatz-karte')?.scrollIntoView({ block: 'center' }), 50) }
  return (
    <div className="hinweis zusatz-hinweis" role="status">
      <span><b>War noch was?</b> Es ist noch keine Kleinigkeit und kein Mehraufwand aufgeschrieben.</span>
      <span className="actions"><Btn onClick={zeigen}>Nachtragen</Btn><Btn onClick={nichts}>Nein, passt</Btn></span>
    </div>
  )
}
