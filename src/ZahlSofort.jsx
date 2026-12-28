import { useEffect, useRef } from 'react'
import { zahlFeld, zahlOder } from './lib/zahl'

/**
 * Zahlenfeld, das beim Verlassen speichert. Wer schneller tippt, als das Netz speichert, verliert nichts: Neue Daten ersetzen nie, was gerade
 * getippt wird, und eine zweite Änderung wartet auf die erste. Unlesbares und Fehlgeschlagenes zeigt wieder den gültigen Wert.
 * speichern(text, vorher) → true, wenn gespeichert. vorher = Zahl, von der aus geändert wurde
 */
export default function ZahlSofort({ wert, zeigen = zahlFeld, speichern, ...p }) {
  const el = useRef(), basis = useRef(wert), laeuft = useRef(false)
  const setzen = (w) => { basis.current = w; if (el.current) el.current.value = zeigen(w) }
  const unberuehrt = () => el.current?.value === zeigen(basis.current)
  useEffect(() => { if (unberuehrt()) setzen(wert) }, [wert])   // eslint-disable-line react-hooks/exhaustive-deps
  const los = async () => {
    const feld = el.current
    if (!feld || laeuft.current || unberuehrt()) return
    const text = feld.value, neu = zahlOder(text, NaN), alt = basis.current
    if (neu === (alt == null ? NaN : Number(alt))) return setzen(alt)   // gleicher Wert, nur anders getippt
    if (text.trim() && Number.isNaN(neu)) { setzen(alt); speichern(text, alt); return }   // speichern meldet, was daran nicht lesbar ist
    laeuft.current = true
    let gut
    try { gut = await speichern(text, alt) } finally { laeuft.current = false }
    if (gut) basis.current = text.trim() ? neu : null
    if (el.current?.value === text) setzen(basis.current)
    else if (el.current && document.activeElement !== el.current) await los()
  }
  return <input ref={el} defaultValue={zeigen(wert)} inputMode="decimal" {...p} onBlur={los} />
}
ZahlSofort.feld = true
