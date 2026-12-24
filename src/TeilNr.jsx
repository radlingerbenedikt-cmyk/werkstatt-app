import { teilNummern } from './lib/fahrzeughistorie'

/** Artikel-, Hersteller- und Bestellnummer klein unter der Bezeichnung */
export default function TeilNr({ p }) {
  const n = teilNummern(p)
  return n.length ? <small className="muted mono teil-nr">{n.join(' · ')}</small> : null
}
