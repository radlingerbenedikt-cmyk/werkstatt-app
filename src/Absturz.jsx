import { Component } from 'react'
import { Btn } from './ui'
import { fehlerMelden, nachladeFehler } from './lib/fehlerprotokoll'

const version = typeof __APP_STAND__ === 'undefined' ? null : __APP_STAND__

/** Fängt Abstürze beim Anzeigen ab: verständliche Meldung statt weißer Seite, dazu eine Meldung an den Chef */
export default class Absturz extends Component {
  state = { fehler: null }
  static getDerivedStateFromError(e) { return { fehler: e || new Error('unbekannt') } }
  componentDidCatch(e) { fehlerMelden(e, { version }) }
  render() {
    if (!this.state.fehler) return this.props.children
    return (
      <div className="fehler" role="alert">
        {nachladeFehler(this.state.fehler) ? 'Diese Seite konnte nicht geladen werden. Bitte Verbindung prüfen.' : 'Hier ist ein Fehler in der App aufgetreten. Deine gespeicherten Daten sind nicht betroffen.'} Nicht gespeicherte Eingaben können beim Neuladen verloren gehen.
        <div className="actions"><Btn onClick={() => window.location.reload()}>App neu laden</Btn>{this.props.zurueck !== false && <Btn onClick={() => { window.location.hash = '#/' }}>Zur Übersicht</Btn>}</div>
      </div>
    )
  }
}

/** Fehler außerhalb der Anzeige (Klicks, Hintergrundaufgaben) */
export function fehlerBeobachten() {
  window.addEventListener('error', (e) => fehlerMelden(e.error || e.message, { version }))
  window.addEventListener('unhandledrejection', (e) => fehlerMelden(e.reason, { version }))
}
