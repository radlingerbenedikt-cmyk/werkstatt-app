import { useState } from 'react'
import { useFirma } from './App'
import { Btn } from './ui'
import { num } from './lib/format'
import { basiszinsStand } from './lib/mahnung'

const K = 'werkstatt-basiszins-geprueft'
const lesen = () => { try { return localStorage.getItem(K) } catch { return null } }

/** Der Basiszinssatz kann sich zum 1.1. und 1.7. ändern. Einmal je Halbjahr daran erinnern, den neuen Wert nachzusehen */
export default function Basiszins() {
  const { firma } = useFirma(), stand = basiszinsStand(), [ok, setOk] = useState(lesen)
  if (!firma || ok === stand) return null
  const fertig = () => { try { localStorage.setItem(K, stand) } catch { /* Speicher gesperrt */ } setOk(stand) }
  return <div className="hinweis" role="status">
    <span>Der Basiszinssatz für Verzugszinsen kann sich zum {stand} geändert haben. Eingetragen sind {num(firma.basiszinssatz ?? 0)} %. Den gültigen Wert nennt die <a href="https://www.bundesbank.de/de/bundesbank/organisation/agb-und-regelungen/basiszinssatz-607820" target="_blank" rel="noreferrer">Bundesbank</a>, ändern lässt er sich unter <a href="#/einstellungen">Einstellungen</a>.</span>
    <span className="actions"><Btn className="small" onClick={fertig}>Stimmt so</Btn></span>
  </div>
}
