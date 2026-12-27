import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { zeitWahl } from './lib/uhrzeit'
import { isoDatum } from './lib/format'

/** Uhrzeit im Viertelstundentakt. Die Liste schließt sich mit der Auswahl von selbst */
export function UhrEin({ value, onChange, leer, ...p }) {
  const { tag, nacht } = zeitWahl(value), o = (t) => <option key={t} value={t}>{t}</option>
  return <select className="uhr-ein" {...p} value={(value || '').slice(0, 5)} onChange={onChange}>{(!value || leer) && <option value="">– : –</option>}{tag.map(o)}<optgroup label="Nachts">{nacht.map(o)}</optgroup></select>
}
UhrEin.feld = true

/**
 * Tag und Uhrzeit nebeneinander. Werte wie bei datetime-local: „2026-12-27T10:15“ oder leer.
 * Mit value und onChange gesteuert, oder als „als“ in Selbst: Dort speichert die Wahl der Uhrzeit sofort, das Datum beim Verlassen.
 */
export const ZeitpunktEin = forwardRef(function ZeitpunktEin({ value, defaultValue, onChange, onInput, onBlur, disabled, type, 'aria-label': name = 'Zeitpunkt', ...p }, ref) {   // eslint-disable-line no-unused-vars
  const [innen, setInnen] = useState(defaultValue || ''), akt = useRef(innen), huelle = useRef(), uhr = useRef('')
  const fest = value !== undefined, v = fest ? value || '' : innen
  if (fest) akt.current = v
  const [tag = '', zeit = ''] = v.split('T')
  if (zeit) uhr.current = zeit.slice(0, 5)
  useImperativeHandle(ref, () => ({ get value() { return akt.current }, set value(t) { akt.current = t || ''; setInnen(t || '') }, focus: () => huelle.current?.querySelector('input')?.focus() }), [])
  const setzen = (n) => { akt.current = n; if (!fest) setInnen(n); onChange?.({ target: { value: n } }); onInput?.() }
  return (
    <span ref={huelle} className="zeitpunkt-ein" onBlur={(e) => { if (!huelle.current.contains(e.relatedTarget)) onBlur?.() }}>
      <input type="date" aria-label={name} aria-invalid={p['aria-invalid']} disabled={disabled} value={tag} onChange={(e) => setzen(e.target.value ? `${e.target.value}T${uhr.current || '08:00'}` : '')} />
      <UhrEin aria-label={`${name}: Uhrzeit`} disabled={disabled} value={zeit} onChange={(e) => { setzen(`${tag || isoDatum()}T${e.target.value}`); onBlur?.() }} />
    </span>
  )
})
ZeitpunktEin.feld = true
