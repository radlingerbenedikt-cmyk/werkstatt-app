import { Chips } from './Annahme'
import { kapitelListe } from './lib/speisekarte-liste'

/** Alle Arbeiten nach den Kapiteln der Speisekarte. Eigene Datei, weil die Speisekarte groß ist */
export default function PaketAlle({ pakete, chip, aktiv, tippen }) {
  const l = kapitelListe(pakete)
  return <div className="paket-kapitel">{l.map((k) => { const n = k.liste.filter((p) => aktiv(p.id)).length
    return <details key={k.titel} open={l.length < 3 || undefined}><summary>{k.titel} <span className="muted">{n ? `${n} von ${k.liste.length}` : k.liste.length}</span></summary><Chips werte={k.liste.map(chip)} aktiv={aktiv} onToggle={tippen} /></details> })}</div>
}
