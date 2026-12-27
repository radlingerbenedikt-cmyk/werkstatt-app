import { Suspense, lazy, useState } from 'react'
import { Btn } from './ui'
import { Chips } from './Annahme'
import { bruttoAus } from './lib/durchsicht'
import { eur } from './lib/format'
import { preisOffen } from './lib/speisekarte'
import { passt } from './lib/suchtext'
import { useFavoriten } from './useFavoriten'

const Alle = lazy(() => import('./PaketAlle'))
export const paketText = (p) => `${p.nr ? `${p.nr} ` : ''}${p.name}${p.festpreis_netto > 0 ? ` · ${eur(bruttoAus(p.festpreis_netto, p.ust_satz))}` : preisOffen(p) ? ' · Preis offen' : ''}`

/** Arbeiten beim Check-in: Favoriten vorne, Suche, und alle nach Kapiteln zum Aufklappen */
export default function PaketKacheln({ pakete, gewaehlt, um }) {
  const [suche, setSuche] = useState(''), [alle, setAlle] = useState(false), [stern, setStern] = useState(false), fav = useFavoriten()
  const t = suche.trim(), an = (id) => gewaehlt.includes(id), eigene = pakete.filter((p) => fav.hat(p.id))
  const vorn = eigene.length ? eigene : pakete.length <= 8 ? pakete : pakete.slice(0, 6)
  const treffer = t ? pakete.filter((p) => String(p.nr) === t || passt(t, [p.name, p.beschreibung])) : null
  const liste = [...pakete.filter((p) => an(p.id) && !(treffer || vorn).includes(p)), ...(treffer ? treffer.slice(0, 40) : vorn)]
  const rest = pakete.length - liste.length, tippen = (id) => (stern ? fav.um(id) : um(id))
  const chip = (p) => [p.id, `${stern || fav.hat(p.id) ? (fav.hat(p.id) ? '★ ' : '☆ ') : ''}${paketText(p)}`], aktiv = (id) => (stern ? fav.hat(id) : an(id))
  return <>
    <div className="label">{stern ? 'Favoriten festlegen: antippen' : 'Pakete (kommen gleich in den Auftrag)'}</div>
    {pakete.length > 8 && <input type="search" aria-label="Arbeit auf der Speisekarte suchen" placeholder="Nummer oder Arbeit suchen, z. B. 21" value={suche} onChange={(e) => setSuche(e.target.value)} style={{ marginBottom: 8 }} />}
    <Chips werte={liste.map(chip)} aktiv={aktiv} onToggle={tippen} />
    {treffer && !treffer.length && <p className="muted">Nichts gefunden.</p>}
    {treffer?.length > 40 && <p className="muted">Noch {treffer.length - 40} weitere Treffer. Bitte genauer suchen.</p>}
    {alle && !t && <Suspense fallback={<p className="muted">Lädt …</p>}><Alle pakete={pakete} chip={chip} aktiv={aktiv} tippen={tippen} /></Suspense>}
    <div className="actions" style={{ marginTop: 8 }}>
      {!t && (alle || rest > 0) && <Btn aria-expanded={alle} onClick={() => { setAlle(!alle); if (alle) setStern(false) }}>{alle ? 'Weniger zeigen' : `+ ${rest} weitere Pakete`}</Btn>}
      <Btn aria-pressed={stern} onClick={() => { setStern(!stern); if (!stern) setAlle(true) }}>{stern ? '★ Favoriten fertig' : '☆ Favoriten festlegen'}</Btn>
    </div>
  </>
}
