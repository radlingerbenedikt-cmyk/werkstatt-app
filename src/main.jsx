import './lib/fremdcode'
import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { DialogProvider, ToastProvider } from './ui'
import './lib/theme'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <HashRouter>
      <ToastProvider>
        <DialogProvider>
          <App />
        </DialogProvider>
      </ToastProvider>
    </HashRouter>
  </React.StrictMode>,
)

// Als App aufs Handy installierbar (PWA) – nur in der echten Version, nicht in der Demo
if (import.meta.env.VITE_DEMO !== '1' && 'serviceWorker' in navigator && window.location.protocol === 'https:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
