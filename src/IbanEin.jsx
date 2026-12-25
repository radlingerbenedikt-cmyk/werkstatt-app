import { useState } from 'react'
import { ibanText } from './lib/eingabe'

/**
 * IBAN: in Vierergruppen angezeigt, gespeichert ohne Leerzeichen. Beim Hineinklicken ändert sich nichts (sonst ginge
 * die Markierung verloren), beim Tippen bleibt der Text, wie er getippt wurde.
 */
export default function IbanEin({ value, onChange, ...p }) {
  const [text, setText] = useState(null)
  return <input {...p} autoCapitalize="characters" autoComplete="off" value={text ?? ibanText(value)} onBlur={() => setText(null)}
    onChange={(e) => { setText(e.target.value); onChange({ target: { value: e.target.value.replace(/\s/g, '').toUpperCase() } }) }} />
}
IbanEin.feld = true
