import { useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Btn, Page } from './ui'
import { RECHTE, VORLAGEN, bleibtVerborgen, darf, rechteHoeren, rechteStand, rechteText, rechtName, umschalten } from './lib/rechte'

/** const darf = useRechte(); darf('rechnungen') */
export function useRechte() {
  const stand = useSyncExternalStore(rechteHoeren, rechteStand)
  return (k) => darf(k, stand)
}

export function KeinRecht({ recht }) {
  return (
    <Page title="Dafür fehlt dir ein Recht">
      <p>Dieser Bereich braucht das Recht „{rechtName(recht)}“. Ein Chef kann es dir unter Einstellungen → Zugänge geben.</p>
      <div className="actions"><Link className="btn primary" to="/">Zur Übersicht</Link></div>
    </Page>
  )
}

/** Chef kreuzt an, was ein Mitarbeiter darf */
export function RechteWaehlen({ konto, busy, speichern, schliessen }) {
  const [r, setR] = useState(konto.rechte || []), weg = bleibtVerborgen(r)
  return (
    <fieldset className="rechte-wahl">
      <legend>Rechte von {konto.email}</legend>
      <p className="muted">Check-in, Halle, Termine, Aufträge und Kunden gehen immer. Alles andere kreuzt du hier an. Fang mit der Funktion im Betrieb an und passe dann einzelne Punkte an.</p>
      <div className="actions" role="group" aria-label="Funktion im Betrieb">
        {VORLAGEN.map(([name, l]) => <Btn key={name} className="small" aria-pressed={String(l) === String(r)} onClick={() => setR(l)}>{name}</Btn>)}
      </div>
      {RECHTE.map(([k, name, text]) => (
        <label key={k} className="rechte-zeile">
          <input type="checkbox" checked={r.includes(k)} onChange={(e) => setR(umschalten(r, k, e.target.checked))} />
          <span><b>{name}</b><small>{text}</small></span>
        </label>
      ))}
      <p><b>Bleibt verborgen:</b> {weg.length ? weg.join(', ') : 'nichts'}.</p>
      <p className="muted">Auswahl: {rechteText(r)}. Gilt sofort, das Menü beim Mitarbeiter passt sich nach spätestens fünf Minuten an.</p>
      <div className="actions"><Btn variant="primary" disabled={busy} onClick={() => speichern(r)}>Rechte speichern</Btn><Btn disabled={busy} onClick={schliessen}>Abbrechen</Btn></div>
    </fieldset>
  )
}
