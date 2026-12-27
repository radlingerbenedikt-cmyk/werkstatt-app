import { useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Page } from './ui'
import { darf, rechteHoeren, rechteStand, rechtName } from './lib/rechte'

/** const darf = useRechte(); darf('rechnungen') */
export function useRechte() {
  const stand = useSyncExternalStore(rechteHoeren, rechteStand)
  return (k) => darf(k, stand)
}

export function KeinRecht({ recht }) {
  return (
    <Page title="Dafür fehlt dir ein Recht">
      <p>Dieser Bereich braucht das Recht „{rechtName(recht)}“. Ein Chef kann es dir unter Einstellungen → Zugänge geben.</p>
      <div className="actions"><Link className="btn primary" to="/">Zur Übersicht</Link></div>
    </Page>
  )
}
