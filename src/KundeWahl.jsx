import { SearchSelect } from './ui'
import { kundeText, sucheKundenMitAuto } from './lib/daten'

const zeile = (k) => (k._auto ? [k._auto.kennzeichen, [k._auto.marke, k._auto.modell].filter(Boolean).join(' '), k.anzeigename].filter(Boolean).join(' · ') : kundeText(k))

/** Kunde suchen, auch über Kennzeichen oder FIN. onSelect(kunde, auto): auto nur, wenn über das Auto gefunden */
export default function KundeWahl({ label = 'Kunde *', value, onSelect, autoFocus }) {
  return <SearchSelect label={label} placeholder="Kennzeichen, Name, Telefon …" search={sucheKundenMitAuto} render={zeile} value={value} autoFocus={autoFocus}
    onSelect={({ _auto, _key, ...k }) => onSelect(k, _auto || null)} />
}
