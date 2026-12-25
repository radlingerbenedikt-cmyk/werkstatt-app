import { useState } from 'react'
import { datumLesen, datumText, monatLesen, monatText } from './lib/eingabe'

/**
 * Datum einfach eintippen: 010318, 1.3.18 oder 01.03.2018. Mit monat nur Monat und Jahr: 1126 oder 11/26.
 * value und e.target.value: „2018-03-01“. Unlesbares wird als Text weitergegeben, damit das Speichern es melden kann.
 */
export default function DatumEin({ value, onChange, monat, ...p }) {
  const lesen = monat ? monatLesen : datumLesen, zeigen = monat ? monatText : datumText
  const [text, setText] = useState(null)
  const [fertig, setFertig] = useState(true)
  const wert = (t) => lesen(t) ?? t
  const eigen = text != null && wert(text) === String(value ?? '')
  const da = eigen && !fertig ? text : zeigen(value)
  const fehler = fertig && da && lesen(da) == null
  return <>
    <input {...p} type="text" inputMode="numeric" autoComplete="off" placeholder={monat ? 'MM/JJ' : 'TT.MM.JJ'} value={da} aria-invalid={fehler ? true : undefined}
      onChange={(e) => { const t = e.target.value; setText(t); setFertig(false); onChange({ target: { value: wert(t) } }) }}
      onBlur={() => setFertig(true)} />
    {fehler && <small className="fehler-text" role="alert">{monat ? 'Bitte Monat und Jahr, z. B. 11/26' : 'Bitte ein Datum, z. B. 01.03.18'}</small>}
  </>
}
DatumEin.feld = true
