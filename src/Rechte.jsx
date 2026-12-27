import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { Btn, Page, useAction, useDialog } from './ui'
import { rpc } from './supabase'
import { falls } from './lib/ladefehler'
import { autorName } from './lib/team'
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
  const dialog = useDialog(), [run, laeuft] = useAction()
  const [eigene, setEigene] = useState(null)      // null: Migration 111 fehlt oder lädt noch
  useEffect(() => { falls(rpc('rechte_vorlagen'), null).then(setEigene, () => {}) }, [])
  const vorlagen = [...VORLAGEN, ...Object.entries(eigene || {}).sort(([a], [b]) => a.localeCompare(b, 'de'))]
  const passend = Object.keys(eigene || {}).find((n) => String(eigene[n]) === String(r))
  const merken = () => run(async () => {
    const name = await dialog.prompt('Unter diesem Namen steht die Auswahl künftig bei jedem Konto als Vorlage.', { title: 'Als Vorlage merken', label: 'Name, z. B. Aushilfe', ok: 'Merken' })
    if (!name) return false
    if (VORLAGEN.some(([n]) => n.toLowerCase() === name.trim().toLowerCase())) throw new Error('Diesen Namen gibt es schon fest. Bitte einen anderen wählen.')
    setEigene(await rpc('rechte_vorlage_setzen', { p_name: name, p_rechte: r }))
  }, 'Vorlage gemerkt')
  const loeschen = () => run(async () => {
    if (!(await dialog.confirm(`Vorlage „${passend}“ löschen? Die Rechte der Konten bleiben, wie sie sind.`, { ok: 'Löschen', danger: true }))) return false
    setEigene(await rpc('rechte_vorlage_setzen', { p_name: passend, p_rechte: null }))
  }, 'Vorlage gelöscht')
  return (
    <fieldset className="rechte-wahl">
      <legend>Rechte von {konto.email}</legend>
      <p className="muted">Check-in, Halle, Termine, Aufträge und Kunden gehen immer. Alles andere kreuzt du hier an. Fang mit der Funktion im Betrieb an und passe dann einzelne Punkte an.</p>
      <div className="actions" role="group" aria-label="Funktion im Betrieb">
        {vorlagen.map(([name, l]) => <Btn key={name} className="small" aria-pressed={String(l) === String(r)} onClick={() => setR(l)}>{name}</Btn>)}
      </div>
      {RECHTE.map(([k, name, text]) => (
        <label key={k} className="rechte-zeile">
          <input type="checkbox" checked={r.includes(k)} onChange={(e) => setR(umschalten(r, k, e.target.checked))} />
          <span><b>{name}</b><small>{text}</small></span>
        </label>
      ))}
      <p><b>Bleibt verborgen:</b> {weg.length ? weg.join(', ') : 'nichts'}.</p>
      <p className="muted">Auswahl: {rechteText(r)}. Gilt sofort, das Menü beim Mitarbeiter passt sich nach spätestens fünf Minuten an.</p>
      <div className="actions"><Btn variant="primary" disabled={busy} onClick={() => speichern(r)}>Rechte speichern</Btn>{eigene && !vorlagen.some(([, l]) => String(l) === String(r)) && <Btn disabled={laeuft} onClick={merken}>Als Vorlage merken</Btn>}{passend && <Btn disabled={laeuft} onClick={loeschen}>Vorlage löschen</Btn>}<Btn disabled={busy} onClick={schliessen}>Abbrechen</Btn></div>
    </fieldset>
  )
}

/** Alle Mitarbeiter nebeneinander: Wer darf was? Erst ankreuzen, dann gemeinsam speichern */
export function RechteTabelle({ konten, busy, speichern }) {
  const leute = konten.filter((k) => k.freigeschaltet && k.rolle !== 'chef' && k.rechte)
  const [neu, setNeu] = useState({})
  if (leute.length < 2) return null
  const von = (k) => neu[k.id] || k.rechte, anders = leute.filter((k) => String(RECHTE.map(([r]) => von(k).includes(r))) !== String(RECHTE.map(([r]) => k.rechte.includes(r))))
  return (
    <details className="aufklapp rechte-uebersicht" style={{ margin: '14px 0' }}>
      <summary>Wer darf was? Alle nebeneinander</summary>
      <div className="rechte-tabelle"><table>
        <thead><tr><th scope="col">Recht</th>{leute.map((k) => <th key={k.id} scope="col" title={k.email}>{autorName(k.email)}</th>)}</tr></thead>
        <tbody>{RECHTE.map(([r, name, text]) => <tr key={r}><th scope="row" title={text}>{name}</th>
          {leute.map((k) => <td key={k.id} className={von(k).includes(r) !== k.rechte.includes(r) ? 'neu' : ''}><label><input type="checkbox" aria-label={`${name} für ${autorName(k.email)}`} disabled={busy} checked={von(k).includes(r)}
            onChange={(e) => setNeu({ ...neu, [k.id]: umschalten(von(k), r, e.target.checked) })} /></label></td>)}</tr>)}</tbody>
      </table></div>
      <p className="muted">Chefs dürfen immer alles und stehen deshalb nicht hier.</p>
      {anders.length > 0 && <div className="actions"><Btn variant="primary" disabled={busy} onClick={async () => { if (await speichern(anders.map((k) => [k, von(k)]))) setNeu({}) }}>{anders.length === 1 ? 'Rechte speichern' : `Rechte für ${anders.length} Konten speichern`}</Btn><Btn disabled={busy} onClick={() => setNeu({})}>Zurücknehmen</Btn></div>}
    </details>
  )
}
