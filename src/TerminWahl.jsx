import { useMemo, useState } from 'react'
import { isoDatum, uhr, zeitText } from './lib/format'

export const tagLang = (ts) => zeitText(ts, { weekday: 'long', day: 'numeric', month: 'long' })
export const dauerText = (m) => (m < 60 ? `${m} Min.` : `${(m / 60).toLocaleString('de-DE')} Std.`)
/** Freie Zeiten nach Tagen in Werkstattzeit: [['2027-01-05', [Zeit, …]], …] */
export function nachTagen(slots) {
  const m = new Map()
  for (const s of slots || []) { const k = isoDatum(new Date(s)); if (!m.has(k)) m.set(k, []); m.get(k).push(s) }
  return [...m.entries()]
}

/** Erst den Tag, dann die Uhrzeit antippen. Für die Buchungsseite und das Kundenportal */
export default function TerminWahl({ slots, zeit, onZeit }) {
  const tage = useMemo(() => nachTagen(slots), [slots]), [tag, setTag] = useState(null)
  const da = tage.find(([k]) => k === (tag || (zeit && isoDatum(new Date(zeit)))))
  return <>
    <div className="label">Tag wählen</div>
    <div className="termin-tage" role="group" aria-label="Tag wählen">
      {tage.map(([k, l]) => <button key={k} type="button" aria-pressed={da?.[0] === k} className={`chip ${da?.[0] === k ? 'an' : ''}`} onClick={() => { setTag(k); if (zeit) onZeit('') }}>
        <b>{zeitText(k, { weekday: 'short' })}</b> {zeitText(k, { day: 'numeric', month: 'numeric' })}<small>{l.length} frei</small></button>)}
    </div>
    {da && <>
      <div className="label">Uhrzeit am {tagLang(da[0])}</div>
      <div className="chips" role="group" aria-label="Uhrzeit wählen">{da[1].map((s) => <button key={s} type="button" aria-pressed={zeit === s} className={`chip ${zeit === s ? 'an' : ''}`} onClick={() => onZeit(s)}>{uhr(s)}</button>)}</div>
    </>}
  </>
}
