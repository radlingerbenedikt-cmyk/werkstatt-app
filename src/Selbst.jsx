import { useEffect, useRef, useState } from 'react'
import { offeneFelder } from './lib/felder'

/**
 * Textfeld, das beim Verlassen von selbst speichert (als="textarea" für mehrere Zeilen).
 * speichern(text, vorher) → true = gespeichert, false = bewusst abgebrochen (das Feld zeigt wieder den Stand aus der Datenbank),
 * undefined = fehlgeschlagen: Der Text bleibt stehen, ist aber deutlich als nicht gespeichert markiert.
 * vorher gibt es nur, wenn sich der Wert während des Tippens woanders geändert hat. Damit fragt useAendern nach.
 */
export default function Selbst({ als: Als = 'input', wert, speichern, ...p }) {
  const el = useRef(), basis = useRef(wert), aktuell = useRef(wert), laeuft = useRef(false)
  const [fehlt, setFehlt] = useState(false)
  aktuell.current = wert
  const merken = () => { if (el.current && el.current.value !== basis.current) offeneFelder.add(el); else offeneFelder.delete(el) }
  const zeigen = (t) => { basis.current = t; if (el.current) el.current.value = t; merken() }
  useEffect(() => { if (el.current.value === basis.current) zeigen(wert) }, [wert])   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { offeneFelder.delete(el) }, [])
  const los = async () => {
    const feld = el.current, text = feld?.value, vorher = basis.current
    if (!feld || laeuft.current) return
    if (text === vorher) { setFehlt(false); if (vorher !== aktuell.current) zeigen(aktuell.current); return }
    laeuft.current = true
    const r = await speichern(text, vorher === aktuell.current ? undefined : vorher)
    laeuft.current = false
    setFehlt(r === undefined)
    if (r === false) zeigen(aktuell.current)
    else if (r !== undefined) {
      basis.current = text; merken()
      if (el.current && el.current.value !== text && !(el.current instanceof Element && document.activeElement === el.current)) await los()   // inzwischen weitergetippt und das Feld schon verlassen
    }
  }
  return (
    <>
      <Als ref={el} defaultValue={wert} aria-invalid={fehlt || undefined} {...p} onInput={merken} onBlur={los} />
      {fehlt && <span className="nicht-gespeichert" role="alert">Noch nicht gespeichert. <button type="button" className="link" onClick={los}>Nochmal speichern</button></span>}
    </>
  )
}
Selbst.feld = true
