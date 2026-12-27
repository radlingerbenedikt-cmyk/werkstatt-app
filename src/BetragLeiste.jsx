import { useFirma } from './App'
import { UST_ARTEN, steuerZeilen, summen } from './lib/steuer'
import { eur, num } from './lib/format'

/** Netto, Steuer und Endbetrag des Auftrags. Bleibt beim Scrollen unten stehen, antippen springt zu den Positionen */
export default function BetragLeiste({ positionen, onClick }) {
  const { firma } = useFirma(), klein = firma?.kleinunternehmer
  if (!positionen.length) return null
  const { gruppen, netto, ust } = summen(positionen, { klein, standard: firma?.standard_ust })
  return (
    <button type="button" className="betrag-leiste" onClick={onClick} title="Zu den Positionen">
      <span className="bl-zahl">{positionen.length} {positionen.length === 1 ? 'Position' : 'Positionen'}</span>
      <span><small>Netto</small> <b className="betrag">{eur(netto)}</b></span>
      {klein ? <span><small>ohne Umsatzsteuer</small></span>
        : steuerZeilen(gruppen).map((z, i) => <span key={i}><small>{z.art ? UST_ARTEN[z.art].label : `USt ${num(z.satz)} %${z.altteil ? ' Altteil' : ''}`}</small> <b className="betrag">{eur(z.ust)}</b></span>)}
      <span className="bl-ende"><small>Endbetrag</small> <b className="betrag">{eur(netto + ust)}</b></span>
    </button>
  )
}
