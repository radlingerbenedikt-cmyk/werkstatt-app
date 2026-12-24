import { useEffect, useRef, useState } from 'react'
import { isoDatum } from './lib/format.js'

// Reine Übersichten, die „heute“ zeigen. Seiten mit Eingaben fehlen hier absichtlich.
export const TAGESSEITEN = ['/', '/halle', '/plan', '/leitstand', '/stempeluhr', '/mobil']
const RUHE = 60000

/** Darf die Seite wegen des neuen Tages neu aufgebaut werden, ohne jemandem etwas wegzunehmen? */
export const darfNeu = ({ alt, neu, pfad, suche = '', getippt, ruhe, fenster }) =>
  neu !== alt && TAGESSEITEN.includes(pfad) && !suche && !getippt && ruhe >= RUHE && !fenster

/** Bleibt die App über Nacht offen (Tablet in der Halle), zeigt sie nach Mitternacht den neuen Tag. Liefert den key der Seite. */
export function useTagWechsel({ pathname, search }) {
  const [runde, setRunde] = useState(0)
  const st = useRef({ alt: isoDatum(), getippt: false, zuletzt: Date.now() }), ort = useRef({})
  ort.current = { pfad: pathname, suche: search }
  useEffect(() => { st.current.alt = isoDatum(); st.current.getippt = false }, [pathname])   // neue Seite: schon mit dem heutigen Tag gebaut
  useEffect(() => {
    const regung = () => { st.current.zuletzt = Date.now() }
    const tippen = (e) => { if (e.target.matches?.('textarea, input:not([type=checkbox]):not([type=radio])')) st.current.getippt = true }
    const pruefen = () => {
      const s = st.current, neu = isoDatum()
      if (!darfNeu({ ...s, ...ort.current, neu, ruhe: Date.now() - s.zuletzt, fenster: !!document.querySelector('[role=dialog]') })) return
      s.alt = neu; setRunde((x) => x + 1)
    }
    const uhr = setInterval(pruefen, 30000), arten = ['pointerdown', 'keydown']
    arten.forEach((a) => window.addEventListener(a, regung, { passive: true, capture: true }))
    window.addEventListener('input', tippen, true); document.addEventListener('visibilitychange', pruefen)
    return () => {
      clearInterval(uhr); arten.forEach((a) => window.removeEventListener(a, regung, { capture: true }))
      window.removeEventListener('input', tippen, true); document.removeEventListener('visibilitychange', pruefen)
    }
  }, [])
  return runde
}
