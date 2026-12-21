import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Btn, useAction, useDialog } from './ui'
import Icon from './Icon'
import { RUNDGANG, leseSchritt, merkeSchritt } from './lib/rundgang'

const EREIGNIS = 'demo-rundgang'
/** Rundgang von überall starten (Übersicht, Demo-Leiste) */
export const rundgangStarten = (n = 0) => window.dispatchEvent(new CustomEvent(EREIGNIS, { detail: n }))

/** Kopfzeile der Demo: Hinweis, Rundgang und Zurücksetzen */
export default function DemoLeiste({ persistent, Ladebild }) {
  const nav = useNavigate()
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [laedt, setLaedt] = useState(false)
  const [schritt, setSchritt] = useState(() => leseSchritt(sessionStorage))
  const [menue, setMenue] = useState(false)

  const gehe = (n) => {
    setSchritt(n); merkeSchritt(sessionStorage, n)
    if (n != null) { nav(RUNDGANG[n].ziel); window.scrollTo(0, 0) }
  }
  useEffect(() => {
    const h = (e) => gehe(e.detail)
    window.addEventListener(EREIGNIS, h)
    return () => window.removeEventListener(EREIGNIS, h)
  })

  const neu = async (mitBeispiel) => {
    setMenue(false)
    const ok = await dialog.confirm(
      mitBeispiel
        ? 'Alle Daten der Demo löschen und mit frischen Beispieldaten neu starten?'
        : 'Alle Daten der Demo löschen und mit einer leeren Datenbank starten? Du trägst dann deine Firmendaten selbst ein.',
      { ok: 'Neu starten', danger: true, title: 'Demo zurücksetzen' })
    if (!ok) return
    merkeSchritt(sessionStorage, null)
    if (mitBeispiel) setLaedt(true)
    run(async () => {
      const m = await import('./demo/pgrest.js')
      await m.demoZuruecksetzen(mitBeispiel)
      window.location.hash = '#/'
      window.location.reload()
    })
  }
  if (laedt && busy) return <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'var(--bg)' }}><Ladebild /></div>

  if (schritt != null) {
    const s = RUNDGANG[schritt], letzter = schritt === RUNDGANG.length - 1
    return (
      <section className="demo-leiste rundgang" aria-label="Rundgang durch die Demo">
        <div className="rundgang-text" role="status">
          <small>Rundgang · Schritt {schritt + 1} von {RUNDGANG.length}</small>
          <b>{s.titel}</b>
          <span>{s.text}</span>
        </div>
        <div className="actions">
          <button type="button" className="link" onClick={() => gehe(null)}>Beenden</button>
          {schritt > 0 && <Btn className="small" onClick={() => gehe(schritt - 1)}>Zurück</Btn>}
          <Btn className="small primary" onClick={() => { if (letzter) { gehe(null); nav('/') } else gehe(schritt + 1) }}>{letzter ? 'Fertig' : 'Weiter'}</Btn>
        </div>
        <progress max={RUNDGANG.length} value={schritt + 1} aria-hidden="true" />
      </section>
    )
  }
  return (
    <div className="demo-leiste">
      <span><b>Demo</b><span className="lang"> · Musterbetrieb mit erfundenen Daten.</span>
        {persistent ? <span className="lang"> Probier alles aus, deine Eingaben bleiben nur in diesem Browser.</span> : ' Eingaben gehen beim Schließen verloren.'}</span>
      <div className="actions">
        <Btn className="small" onClick={() => gehe(0)} disabled={busy}>Rundgang</Btn>
        <Btn className="small" onClick={() => setMenue(!menue)} aria-expanded={menue} disabled={busy}>Zurücksetzen</Btn>
      </div>
      {menue && <div className="demo-menue">
        <Btn className="small" onClick={() => neu(true)}>Beispieldaten neu laden</Btn>
        <Btn className="small" onClick={() => neu(false)}>Leer starten</Btn>
      </div>}
    </div>
  )
}

/** Einstieg auf der Übersicht: der Weg eines Autos durch die Werkstatt */
export function RundgangKarte() {
  const [weg, setWeg] = useState(() => { try { return localStorage.getItem('werkstatt.demo.karte') === 'weg' } catch { return false } })
  if (weg) return null
  const ausblenden = () => { setWeg(true); try { localStorage.setItem('werkstatt.demo.karte', 'weg') } catch { /* nur bis zum Neuladen */ } }
  return (
    <section className="card rundgang-karte" aria-labelledby="rundgang-titel">
      <div className="card-head">
        <h2 id="rundgang-titel">Vom Termin bis zur Rechnung in 6 Schritten</h2>
        <div className="actions">
          <button type="button" className="link" onClick={ausblenden}>Ausblenden</button>
          <Btn variant="primary" onClick={() => rundgangStarten(0)}>Rundgang starten</Btn>
        </div>
      </div>
      <ol className="rundgang-weg">
        {RUNDGANG.map((s, i) => <li key={s.ziel}><button type="button" onClick={() => rundgangStarten(i)}><Icon name={s.icon} size={20} /><span>{s.titel}</span></button></li>)}
      </ol>
    </section>
  )
}
