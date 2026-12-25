import { Kennzeichen } from './ui'

/** Um wen und welches Auto geht es gerade? Immer gleich, immer sichtbar: Kennzeichen, Auto, Kunde. */
export default function Gewaehlt({ kunde, fahrzeug, link, fest, children }) {
  const name = kunde && (kunde.anzeigename || kunde.firmenname || [kunde.vorname, kunde.nachname].filter(Boolean).join(' '))
  if (!name && !fahrzeug?.kennzeichen) return null
  const auto = [fahrzeug?.marke, fahrzeug?.modell].filter(Boolean).join(' ')
  return (
    <div className={`gewaehlt-leiste ${fest ? 'fest' : ''}`} role="group" aria-label="Ausgewählt">
      <Kennzeichen kz={fahrzeug?.kennzeichen} ersatz="Ohne Fahrzeug" />
      <div className="gewaehlt-wer">
        {link ? <a href={link}><b>{name || 'Ohne Namen'}</b></a> : <b>{name || 'Ohne Namen'}</b>}
        {auto && <span className="muted">{auto}</span>}
      </div>
      {children}
    </div>
  )
}
