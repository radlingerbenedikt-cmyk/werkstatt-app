import { useState } from 'react'
import { AMPEL_TEXT, gesamt } from './lib/prozess'

/** Vier Punkte in der Liste. Farbe und Form, damit es auch ohne Farbsehen lesbar ist */
export function AmpelPunkte({ l }) {
  if (!l.length) return null
  const offen = l.filter((x) => ['rot', 'gelb'].includes(x.farbe))
  return <span className="ampel-punkte" role="img" aria-label={offen.length ? offen.map((x) => `${x.name}: ${x.text}`).join('. ') : 'Ablauf eingehalten'} title={l.map((x) => `${x.name}: ${x.text}`).join('\n')}>
    {l.map((x) => <i key={x.key} className={`ampel-punkt ${x.farbe}`} />)}</span>
}

/** Im Auftrag: jeder Schritt mit Farbe, Antippen zeigt, was fehlt, und führt hin */
export default function Ampel({ l, wege = {} }) {
  const [auf, setAuf] = useState(null)
  if (!l.length) return null
  const x = l.find((y) => y.key === auf), farbe = gesamt(l)
  return (
    <section className={`ampel ${farbe}`} aria-label="Ablauf geprüft">
      <div className="ampel-reihe">{l.map((y) => <button key={y.key} type="button" aria-expanded={auf === y.key} onClick={() => setAuf(auf === y.key ? null : y.key)}><i className={`ampel-punkt ${y.farbe}`} aria-hidden="true" /><b>{y.name}</b><small>{AMPEL_TEXT[y.farbe]}</small></button>)}</div>
      {x && <div className="ampel-text">{x.text}. {x.farbe !== 'gruen' && wege[x.key] && (!Array.isArray(wege[x.key]) ? wege[x.key] : <button type="button" className="link" onClick={wege[x.key][1]}>{wege[x.key][0]}</button>)}</div>}
    </section>
  )
}
