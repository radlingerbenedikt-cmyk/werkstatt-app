import { Link, useLocation } from 'react-router-dom'
import { Page } from '../ui'

export default function NichtGefunden() {
  const { pathname } = useLocation()
  return (
    <Page title="Seite nicht gefunden">
      <p>Unter <span className="mono" style={{ overflowWrap: 'anywhere' }}>{pathname.slice(0, 80)}</span> gibt es nichts. Vielleicht ist der Link alt oder unvollständig.</p>
      <div className="actions"><Link className="btn primary" to="/">Zur Übersicht</Link></div>
    </Page>
  )
}
