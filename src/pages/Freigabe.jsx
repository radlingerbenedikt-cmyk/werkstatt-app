import { Belehrung, RechtLinks, bestaetigungAnstossen } from './Rechtliches'
import { useState } from 'react'
import { rpc, demoMode } from '../supabase'
import { Btn, useAction, useLoad } from '../ui'
import { datum, eur, zeitText } from '../lib/format'
import { falls } from '../lib/ladefehler'
import { SOFORT_TEXT } from '../../supabase/functions/_shared/recht.js'

/** Öffentliche Seite für den Kunden – ohne Anmeldung, nur über den Link mit Token */
export default function Freigabe({ token }) {
  const [run, busy] = useAction()
  const [name, setName] = useState('')
  const [frage, setFrage] = useState('')
  const [frageOk, setFrageOk] = useState(false)
  const [frage_, setFrage_] = useState(null)
  const state = useLoad(() => rpc('freigabe_lesen', { p_token: token }), [token])
  const d = state.data
  // Widerruf und Bestätigung (Migration 068); null, solange sie fehlt
  const vertrag = useLoad(() => falls(rpc('freigabe_vertrag_lesen', { p_token: token }), null), [token])
  const kaputt = /invalid input syntax/.test(state.error?.message || '')   // abgeschnittener Link
  const nochmal = () => { state.reload(); vertrag.reload() }
  const v = vertrag.data
  const [sofort, setSofort] = useState(false)
  const entscheiden = (ok) => run(async () => {
    if (!name.trim()) throw new Error('Bitte Ihren Namen eingeben')
    if (ok && v?.aktiv) {
      await rpc('freigabe_beauftragen', { p_token: token, p_name: name.trim(), p_sofort: sofort })
      if (v.hat_email) await bestaetigungAnstossen('auftrag', token).catch(() => false)
      vertrag.reload()
    } else await rpc('freigabe_entscheiden', { p_token: token, p_ok: ok, p_name: name.trim() })
    setFrage_(null)
    state.reload()
  })

  return (
    <div className="freigabe-seite">
      {demoMode && <div className="demo-leiste"><span><b>Demo</b> · So sieht dein Kunde die Freigabe auf dem Handy.</span><button className="link" onClick={() => window.history.back()}>← zurück zur App</button></div>}
      <div className="freigabe-box">
        {state.loading && !d && <div className="laden">Lädt …</div>}
        {!kaputt && (state.error || vertrag.error) && <div className="hinweis" role="alert">Die Seite konnte nicht vollständig geladen werden. Bitte prüfen Sie Ihre Internetverbindung. <Btn onClick={nochmal}>Nochmal laden</Btn></div>}
        {(kaputt || (!state.error && state.data === null && !state.loading)) && <p>Dieser Link ist ungültig. Bitte rufen Sie uns an.</p>}
        {d && (
          <>
            <div className="muted">{d.firma}</div>
            <h1 style={{ margin: '4px 0 2px' }}>Freigabe für Ihr Fahrzeug</h1>
            <div className="muted">{[d.kennzeichen, d.fahrzeug].filter(Boolean).join(' · ')} · Auftrag {d.auftragsnr}</div>
            {d.foto && <img src={d.foto} alt="Foto vom Fahrzeug" className="freigabe-foto" />}
            <p style={{ fontSize: '1.1rem' }}>{d.text}</p>
            <div className="freigabe-preis">{eur(d.brutto)} <span className="muted">inkl. {Number(d.ust_satz)} % MwSt.</span></div>

            {v?.aktiv && <Belehrung />}
            {d.status === 'offen' && !d.abgelaufen && !vertrag.error && !vertrag.loading && (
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
                    {frage_ === 'ja' && v?.aktiv && <label className="field check" style={{ margin: '12px 0' }}><input type="checkbox" checked={sofort} onChange={(e) => setSofort(e.target.checked)} /><span>{SOFORT_TEXT}<br /><small className="muted">Freiwillig. Ohne Haken beginnen wir erst nach 14 Tagen.</small></span></label>}
                    <div className="freigabe-knoepfe" style={{ marginTop: 10 }}>
                      <Btn variant="primary" className="gross" onClick={() => entscheiden(frage_ === 'ja')} disabled={busy}>{frage_ === 'ja' ? 'Ja, kostenpflichtig beauftragen' : 'Ja, ablehnen'}</Btn>
                      <Btn className="gross" onClick={() => setFrage_(null)}>Zurück</Btn>
                    </div>
                  </div>
                )}
              </>
            )}
            {d.status === 'offen' && d.abgelaufen && <div className="hinweis">Der Link ist abgelaufen. Bitte rufen Sie uns an{d.telefon ? `: ${d.telefon}` : '.'}</div>}
            {d.status === 'freigegeben' && <div className="info">✔ Danke! Sie haben die Arbeit am {zeitText(d.entschieden_am, { dateStyle: 'medium', timeStyle: 'medium' })} freigegeben ({d.entschieden_von}).{(!v?.aktiv || v.sofort_beginn) && !v?.widerrufen_am && ' Wir legen los.'}</div>}
            {d.status === 'freigegeben' && v?.aktiv && !v.widerrufen_am && <p>{!v.sofort_beginn && `Wir beginnen nach dem ${datum(v.frist_bis)}. Soll es schneller gehen, rufen Sie uns bitte an. `}{demoMode ? 'Demo: Die Bestätigung würde per E-Mail kommen.' : v.bestaetigt ? 'Die Auftragsbestätigung haben wir Ihnen per E-Mail geschickt.' : 'Die Auftragsbestätigung bekommen Sie noch von uns.'}</p>}
            {v?.widerrufen_am && <div className="hinweis">Ihr Widerruf ist am {zeitText(v.widerrufen_am, { dateStyle: 'medium', timeStyle: 'medium' })} Uhr eingegangen.</div>}
            {d.status === 'abgelehnt' && <div className="hinweis">Sie haben die Arbeit am {zeitText(d.entschieden_am, { dateStyle: 'medium', timeStyle: 'medium' })} abgelehnt. Wir führen sie nicht aus.</div>}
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
        <RechtLinks token={v?.aktiv && d?.status === 'freigegeben' ? token : undefined} />
      </div>
    </div>
  )
}
