import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { useFokus } from './useFokus'
import { useZurueck } from './useZurueck'
import { setCockpit, useBreit, useCockpit } from './lib/halter'

/** Bildschirm anlassen. Das Gerät gibt die Sperre beim Wegschalten zurück, danach wird sie neu geholt */
function useWach(an) {
  const [stand, setStand] = useState('')
  useEffect(() => {
    if (!an) return setStand('')
    if (!navigator.wakeLock) return setStand('geht-nicht')
    let weg = false, sperre = null, holt = false
    const holen = async () => {
      if (weg || holt || sperre || document.hidden) return
      holt = true
      try {
        const s = await navigator.wakeLock.request('screen')
        if (weg) { s.release().catch(() => {}); return }
        sperre = s; setStand('an')
        s.addEventListener('release', () => { if (sperre === s) sperre = null; if (!weg) setStand('aus') })
      } catch { if (!weg) setStand('aus') } finally { holt = false }   // z. B. Stromsparmodus: beim nächsten Antippen wieder
    }
    holen()
    document.addEventListener('visibilitychange', holen); window.addEventListener('pointerdown', holen)
    return () => { weg = true; document.removeEventListener('visibilitychange', holen); window.removeEventListener('pointerdown', holen); sperre?.release().catch(() => {}) }
  }, [an])
  return stand
}
const WACH = {
  an: 'Bildschirm bleibt an.',
  aus: 'Der Bildschirm kann gerade ausgehen. Tippe einmal irgendwo hin. Im Stromsparmodus geht es nicht.',
  'geht-nicht': 'Dieser Browser kann den Bildschirm nicht anlassen. Stelle am Gerät die automatische Sperre auf „Nie“.',
}

/** Zustand der Schublade für den App-Rahmen */
export function useSchublade(ort) {
  const c = useCockpit(), breit = useBreit(), an = c.an && breit
  const [offen, setOffen] = useState(false), leiste = useRef(), wach = useWach(an)
  const auf = an && offen, zu = () => setOffen(false)
  useEffect(zu, [ort, an])
  useFokus(leiste, auf)
  useZurueck(zu, auf)
  useEffect(() => {
    if (!auf) return
    const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal-bg, .suche-bg')) zu() }
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('keydown', esc)
      if (leiste.current?.contains(document.activeElement)) document.activeElement.blur()   // sonst bleibt der Fokus im ausgeblendeten Menü
    }
  }, [auf])
  return { an, auf, seite: c.seite, leiste, wach, zu, oeffnen: () => { if (leiste.current) leiste.current.scrollTop = 0; setOffen(true) } }
}

/** Lasche am Rand und der abgedunkelte Hintergrund */
export function SchubladeGriff({ s }) {
  if (!s.an) return null
  return <>
    <button type="button" className="cockpit-lasche" aria-expanded={s.auf} aria-controls="seitenmenue" onClick={(e) => { e.currentTarget.focus(); s.oeffnen() }}><Icon name="mehr" size={20} /> Menü</button>
    <div className="cockpit-hinten" onClick={s.zu} />
  </>
}
export function SchubladeKopf({ s }) {
  const andere = s.seite === 'links' ? 'rechts' : 'links'
  return <div className="leiste-knoepfe" role="group" aria-label="Menü">
    <button type="button" onClick={() => setCockpit({ seite: andere })}>Nach {andere}</button>
    <button type="button" onClick={s.zu}>Schließen</button>
  </div>
}

/** An- und Ausschalter. Am Handy unsichtbar */
export function CockpitKnopf({ wach, className = 'link' }) {
  const c = useCockpit(), breit = useBreit()
  if (!breit) return null
  return <>
    <button type="button" className={className} aria-pressed={c.an} onClick={() => setCockpit({ an: !c.an })} title={c.an ? 'Zurück zur normalen Ansicht' : 'Für ein iPad im Halter: Bildschirm bleibt an, Menü gleitet ein, Scanner mit Frontkamera'}><Icon name="fenster" size={16} /> {c.an ? 'Cockpit beenden' : 'iPad-Cockpit'}</button>
    {c.an && wach && <small className="cockpit-wach" role="status">{WACH[wach]}</small>}
  </>
}
