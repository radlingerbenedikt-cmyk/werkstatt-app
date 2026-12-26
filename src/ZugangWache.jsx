import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { Btn } from './ui'
import { rechteMerken } from './lib/rechte'
import { zugangAuswerten } from './lib/zugang'

/** Prüft nach der Anmeldung, ob das Konto freigeschaltet ist; sonst Hinweis statt App */
export function useZugang(aktiv, runde = 0) {
  const [z, setZ] = useState(aktiv ? 'pruefen' : 'frei')
  useEffect(() => {
    if (!aktiv) return
    let lebt = true
    supabase.rpc('zugang_ich').then((r) => { if (!lebt) return; rechteMerken(r.data?.rechte, r.data?.chef); setZ(zugangAuswerten(r)) }, () => lebt && setZ('frei'))
    // Auch während der Arbeit nachsehen: Sperre und Fernabmeldung sollen nicht erst beim nächsten Start wirken
    let zuletzt = Date.now()
    const nachsehen = () => {
      if (document.hidden || !navigator.onLine || Date.now() - zuletzt < 60000) return
      zuletzt = Date.now()
      supabase.rpc('zugang_ich').then((r) => { const n = zugangAuswerten(r); if (lebt && r.data?.rechte) rechteMerken(r.data.rechte, r.data.chef); if (lebt && n !== 'frei') setZ(n) }, () => {})
    }
    const uhr = setInterval(nachsehen, 300000)
    document.addEventListener('visibilitychange', nachsehen)
    return () => { lebt = false; clearInterval(uhr); document.removeEventListener('visibilitychange', nachsehen) }
  }, [aktiv, runde])
  return z
}

export function Gesperrt({ grund, abmelden }) {
  return (
    <div style={{ maxWidth: 480, margin: '80px auto', padding: 24 }} className="card">
      <h1 style={{ marginTop: 0 }}>{grund === 'zeit' ? 'Außerhalb der Zugangszeiten' : 'Die App ist gesperrt'}</h1>
      <p>{grund === 'zeit' ? 'Dein Konto ist nur zu den Zeiten offen, die dein Chef eingestellt hat.' : 'Der Chef hat aus Sicherheitsgründen alle Zugänge gesperrt. Bitte sprich ihn direkt an.'}</p>
      <div className="actions"><Btn variant="primary" onClick={() => window.location.reload()}>Nochmal prüfen</Btn><Btn onClick={abmelden}>Abmelden</Btn></div>
    </div>
  )
}

export function NichtFreigeschaltet({ email, abmelden }) {
  return (
    <div style={{ maxWidth: 480, margin: '80px auto', padding: 24 }} className="card">
      <h1 style={{ marginTop: 0 }}>Noch nicht freigeschaltet</h1>
      <p>Das Konto <strong>{email}</strong> ist angemeldet, hat aber noch keinen Zugang zu den Werkstattdaten.</p>
      <p className="muted">Bitte einen Kollegen, es unter <strong>Einstellungen → Zugänge</strong> freizuschalten. Danach neu anmelden.</p>
      <Btn onClick={abmelden}>Abmelden</Btn>
    </div>
  )
}
