import { useState } from 'react'
import { Btn } from './ui'

/** Mehreres ankreuzen und dann gemeinsam übernehmen. Was nicht geklappt hat, bleibt ausgewählt */
export function useAuswahl() {
  const [wahl, setWahl] = useState([]), [busy, setBusy] = useState(false)
  const um = (p) => setWahl((l) => (l.some((x) => x.id === p.id) ? l.filter((x) => x.id !== p.id) : [...l, p]))
  /** nehmen(p) → true, wenn gebucht. Der Reihe nach, beim ersten Fehler ist Schluss */
  const los = async (nehmen) => {
    setBusy(true)
    try {
      for (const p of wahl) {
        if (!(await nehmen(p))) return false
        setWahl((l) => l.filter((x) => x.id !== p.id))
      }
      return true
    } finally { setBusy(false) }
  }
  return { wahl, um, an: (p) => wahl.some((x) => x.id === p.id), leeren: () => setWahl([]), los, busy }
}

/** Leiste mit allem, was gerade ausgewählt ist: antippen nimmt es wieder heraus */
export default function Auswahl({ a, knopf, onLos }) {
  if (!a.wahl.length) return null
  return (
    <div className="auswahl-leiste" role="group" aria-label="Ausgewählt zum Übernehmen">
      <div className="auswahl-liste">{a.wahl.map((p) => <button key={p.id} type="button" disabled={a.busy} onClick={() => a.um(p)} aria-label={`${p.name} wieder abwählen`}>{p.name} <span aria-hidden="true">×</span></button>)}</div>
      <div className="actions"><Btn onClick={a.leeren} disabled={a.busy}>Auswahl leeren</Btn><Btn variant="primary" onClick={onLos} disabled={a.busy}>{a.busy ? 'Wird übernommen …' : `${a.wahl.length} ${knopf}`}</Btn></div>
    </div>
  )
}
