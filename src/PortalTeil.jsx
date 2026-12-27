import { useEffect, useState } from 'react'
import Icon from './Icon'

/** Aufklappbarer Abschnitt im Kundenportal. „kurz“ steht auch zugeklappt da */
export function Klapp({ icon, titel, kurz, offen = false, className = '', innen, children, ...rest }) {
  return (
    <details className={`portal-karte portal-klapp ${className}`} open={offen} ref={innen} {...rest}>
      <summary><Icon name={icon} /><h2>{titel}</h2>{kurz != null && <span className="portal-kurz">{kurz}</span>}</summary>
      <div className="portal-inhalt">{children}</div>
    </details>
  )
}

/** Laden und still auffrischen: Beim Nachladen und bei einer Störung bleibt der letzte Stand stehen */
export function useFrisch(fn, takt) {
  const [stand, setStand] = useState({ data: undefined, loading: true, error: null, am: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let aktiv = true
    setStand((s) => ({ ...s, loading: true }))
    fn().then((data) => aktiv && setStand({ data, loading: false, error: null, am: new Date() }))
      .catch((error) => aktiv && setStand((s) => ({ ...s, loading: false, error })))
    return () => { aktiv = false }
  }, [takt, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  return { ...stand, reload: () => setTick((t) => t + 1) }
}

/** Zählt weiter, solange die Seite zu sehen ist, und sofort, wenn der Kunde zu ihr zurückkommt */
export function useTakt(ms) {
  const [takt, setTakt] = useState(0)
  useEffect(() => {
    const weiter = () => { if (!document.hidden) setTakt((t) => t + 1) }
    const uhr = setInterval(weiter, ms)
    document.addEventListener('visibilitychange', weiter)
    window.addEventListener('online', weiter)
    return () => { clearInterval(uhr); document.removeEventListener('visibilitychange', weiter); window.removeEventListener('online', weiter) }
  }, [ms])
  return takt
}
