import { useState } from 'react'
import { zahlFeld, zahlLesen } from './lib/zahl'

/**
 * Zahlenfeld für Rechner. Ersetzt <input type="number">: Dort wird aus „12,50“ je nach Browser still 1250.
 * value und e.target.value wie gehabt: Text mit Punkt („12.5“), leer bei leerer oder unlesbarer Eingabe.
 */
export function ZahlEin({ value, onChange, ...p }) {
  const [text, setText] = useState(null)      // was gerade dasteht, solange es zu value passt
  const [fertig, setFertig] = useState(false)   // Fehler erst nach dem Verlassen zeigen, nicht mitten im Tippen
  const lesen = (t) => { try { return { wert: String(zahlLesen(t) ?? '') } } catch (e) { return { wert: '', fehler: e.message } } }
  const eigen = text != null && lesen(text).wert === String(value ?? '')   // von außen geändert: der neue Wert gilt
  const fehler = eigen && fertig ? lesen(text).fehler : null
  return <>
    <input {...p} type="text" inputMode="decimal" autoComplete="off" value={eigen ? text : zahlFeld(value)} aria-invalid={fehler ? true : undefined}
      onChange={(e) => { const t = e.target.value; setText(t); setFertig(false); onChange({ target: { value: lesen(t).wert } }) }}
      onBlur={() => setFertig(true)} />
    {fehler && <small className="fehler-text" role="alert">{fehler}</small>}
  </>
}
