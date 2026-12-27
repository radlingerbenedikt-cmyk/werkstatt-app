import { useState } from 'react'
import { useFirma } from './App'
import { Btn, Card, useAction } from './ui'
import { useAendern } from './useAendern'
import { PORTAL_STILE, portalStil } from './lib/portalstil'

/** Einstellungen → Kunden: welche Ansicht die Kunden in ihrem Portal sehen */
export default function PortalAussehen() {
  const { firma, reloadFirma } = useFirma()
  const aendern = useAendern(firma), [run, busy] = useAction()
  const [wahl, setWahl] = useState(null), jetzt = portalStil(firma?.portal_stil), an = wahl || jetzt
  if (!firma || firma.portal_stil === undefined) return null   // Migration 115 fehlt noch
  const speichern = () => run(async () => {
    if (!(await aendern('firma', { portal_stil: an }, { geaendert_am: new Date().toISOString() }))) return false
    await reloadFirma(); setWahl(null)
  }, 'Kundenportal umgestellt')
  return (
    <Card title="Aussehen des Kundenportals" actions={<Btn variant="primary" onClick={speichern} disabled={busy || an === jetzt}>Speichern</Btn>}>
      <div className="stil-wahl" role="radiogroup" aria-label="Ansicht des Kundenportals">
        {PORTAL_STILE.map(([k, name, text]) => (
          <button key={k} type="button" role="radio" aria-checked={an === k} onClick={() => setWahl(k)}>
            <span className={`stil-bild bild-${k}`} aria-hidden="true"><i /><i /><i /><i /><i /></span>
            <b>{name}{jetzt === k && <small> aktiv</small>}</b><span className="muted">{text}</span>
          </button>
        ))}
      </div>
      <p className="muted" style={{ marginBottom: 0 }}>Gilt für alle Kunden, auch für schon verschickte Links. Ansehen: im Auftrag auf „Kundenportal“, dann „Ansehen, wie der Kunde“.</p>
    </Card>
  )
}
