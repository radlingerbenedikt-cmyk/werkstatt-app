import { DatenschutzLink } from './Datenschutzhinweis'
import { useState } from 'react'
import { rpc, demoMode } from '../supabase'
import { Btn, useAction, useLoad } from '../ui'
import { eur } from '../lib/format'

/** Öffentliche Seite für den Kunden – ohne Anmeldung, nur über den Link mit Token */
export default function Freigabe({ token }) {
  const [run, busy] = useAction()
  const [name, setName] = useState('')
  const [frage, setFrage] = useState('')
  const [frageOk, setFrageOk] = useState(false)
  const [frage_, setFrage_] = useState(null)
  const state = useLoad(() => rpc('freigabe_lesen', { p_token: token }), [token])
  const d = state.data
  const entscheiden = (ok) => run(async () => {
    if (!name.trim()) throw new Error('Bitte Ihren Namen eingeben')
    await rpc('freigabe_entscheiden', { p_token: token, p_ok: ok, p_name: name.trim() })
    setFrage_(null)
    state.reload()
  })

  return (
    <div className="freigabe-seite">
      {demoMode && <div className="demo-leiste"><span><b>Demo</b> · So sieht dein Kunde die Freigabe auf dem Handy.</span><button className="link" onClick={() => window.history.back()}>← zurück zur App</button></div>}
      <div className="freigabe-box">
        {state.loading && !d && <div className="laden">Lädt …</div>}
        {(state.error || (state.data === null && !state.loading)) && <p>Dieser Link ist ungültig. Bitte rufen Sie uns an.</p>}
        {d && (
          <>
            <div className="muted">{d.firma}</div>
            <h1 style={{ margin: '4px 0 2px' }}>Freigabe für Ihr Fahrzeug</h1>
            <div className="muted">{[d.kennzeichen, d.fahrzeug].filter(Boolean).join(' · ')} · Auftrag {d.auftragsnr}</div>
            {d.foto && <img src={d.foto} alt="Foto vom Fahrzeug" className="freigabe-foto" />}
            <p style={{ fontSize: '1.1rem' }}>{d.text}</p>
            <div className="freigabe-preis">{eur(d.brutto)} <span className="muted">inkl. {Number(d.ust_satz)} % MwSt.</span></div>

            {d.status === 'offen' && !d.abgelaufen && (
              <>
                <label className="field"><span>Ihr Name</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" aria-label="Ihr Name" /></label>
                {!frage_ ? (
                  <div className="freigabe-knoepfe">
                    <Btn variant="primary" className="gross" onClick={() => (name.trim() ? setFrage_('ja') : run(async () => { throw new Error('Bitte Ihren Namen eingeben') }))} disabled={busy}>✔ Freigeben</Btn>
                    <Btn className="gross" onClick={() => (name.trim() ? setFrage_('nein') : run(async () => { throw new Error('Bitte Ihren Namen eingeben') }))} disabled={busy}>✕ Nicht machen</Btn>
                  </div>
                ) : (
                  <div className="hinweis">
                    {frage_ === 'ja' ? `Arbeit für ${eur(d.brutto)} verbindlich beauftragen?` : 'Arbeit ablehnen?'}
                    <div className="freigabe-knoepfe" style={{ marginTop: 10 }}>
                      <Btn variant="primary" className="gross" onClick={() => entscheiden(frage_ === 'ja')} disabled={busy}>{frage_ === 'ja' ? 'Ja, kostenpflichtig beauftragen' : 'Ja, ablehnen'}</Btn>
                      <Btn className="gross" onClick={() => setFrage_(null)}>Zurück</Btn>
                    </div>
                  </div>
                )}
              </>
            )}
            {d.status === 'offen' && d.abgelaufen && <div className="hinweis">Der Link ist abgelaufen. Bitte rufen Sie uns an{d.telefon ? `: ${d.telefon}` : '.'}</div>}
            {d.status === 'freigegeben' && <div className="info">✔ Danke! Sie haben die Arbeit am {new Date(d.entschieden_am).toLocaleString('de-DE')} freigegeben ({d.entschieden_von}). Wir legen los.</div>}
            {d.status === 'abgelehnt' && <div className="hinweis">Sie haben die Arbeit am {new Date(d.entschieden_am).toLocaleString('de-DE')} abgelehnt. Wir führen sie nicht aus.</div>}
            {d.status === 'zurueckgezogen' && <div className="hinweis">Diese Anfrage ist nicht mehr aktuell.</div>}
            <div className="freigabe-frage">
              {frageOk ? <div className="info">✔ Ihre Frage ist angekommen – wir melden uns.</div> : <>
                <label className="field"><span>Frage dazu? Schreiben Sie uns</span><textarea rows={2} value={frage} onChange={(e) => setFrage(e.target.value)} aria-label="Ihre Frage" /></label>
                <button className="btn" disabled={busy || !frage.trim()} onClick={() => run(async () => {
                  await rpc('freigabe_frage', { p_token: token, p_name: name || d.kunde, p_text: frage }); setFrageOk(true)
                })}>Frage senden</button>
              </>}
            </div>
            {d.telefon && <p className="muted" style={{ marginTop: 20 }}>Lieber anrufen? <a href={`tel:${d.telefon.replace(/\s/g, '')}`}>{d.telefon}</a></p>}
          </>
        )}
        <DatenschutzLink />
      </div>
    </div>
  )
}
