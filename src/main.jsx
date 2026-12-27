import './lib/fremdcode'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import DateiAblage from './DateiAblage'
import { DialogProvider, ToastProvider } from './ui'
import './lib/theme'
import { felderSichern, zahlenMarkieren } from './lib/felder'
import Absturz, { fehlerBeobachten } from './Absturz'
import './styles.css'
import './skins.css'
import './optik.css'
import './altes-programm.css'
import './lib/optik'

fehlerBeobachten()
felderSichern()
zahlenMarkieren()
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <ToastProvider>
        <DateiAblage />
        <DialogProvider>
          <Absturz zurueck={false}><App /></Absturz>
        </DialogProvider>
      </ToastProvider>
    </HashRouter>
  </React.StrictMode>,
)

// Als App aufs Handy installierbar (PWA) – nur in der echten Version, nicht in der Demo
if (import.meta.env.VITE_DEMO !== '1' && 'serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
