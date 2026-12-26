import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { bestaetigungAnmelden, sitzungsId } from './lib/anmeldung'
import { Btn, Field, Modal, useAction, useDialog, useLoad } from './ui'

const NotfallAnmelden = lazy(() => import('./Notfall'))
const nurZiffern = (s) => s.replace(/\D/g, '').slice(0, 6)
const meldung = (e) => (/invalid|expired/i.test(e?.message || '') ? 'Der Code stimmt nicht oder ist abgelaufen. Bitte den aktuellen Code eingeben.' : e?.message || 'Prüfung fehlgeschlagen')

async function faktoren() {
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) throw new Error(error.message)
  return data.all || []
}
async function pruefen(factorId, code) {
  if (code.length !== 6) throw new Error('Bitte den 6-stelligen Code eingeben')
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code })
  if (error) throw new Error(meldung(error))
}

function CodeFeld({ code, setCode, onEnter }) {
  return <Field label="6-stelliger Code"><input value={code} onChange={(e) => setCode(nurZiffern(e.target.value))} inputMode="numeric" autoComplete="one-time-code" autoFocus onKeyDown={(e) => e.key === 'Enter' && onEnter()} style={{ fontSize: '1.3rem', letterSpacing: '.2em' }} /></Field>
}

/** Einrichtung: QR-Code scannen, ersten Code bestätigen */
function Einrichten({ onFertig }) {
  const [run, busy] = useAction()
  const [code, setCode] = useState('')
  const [totp, setTotp] = useState(null)
  const [fehler, setFehler] = useState(null)
  const gestartet = useRef(false)
  const start = async () => {
    setFehler(null)
    try {
      for (const f of (await faktoren()).filter((x) => x.status !== 'verified')) await supabase.auth.mfa.unenroll({ factorId: f.id })   // abgebrochene Versuche
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Werkstatt', friendlyName: `Handy ${new Date().toISOString().slice(0, 16)}` })
      if (error) throw new Error(error.message)
      setTotp({ id: data.id, qr: data.totp.qr_code, geheim: data.totp.secret })
    } catch (e) { setFehler(e.message) }
  }
  useEffect(() => { if (!gestartet.current) { gestartet.current = true; start() } }, [])
  const fertig = () => run(async () => { await pruefen(totp.id, code); onFertig() }, 'Zwei-Faktor-Anmeldung ist aktiv')
  if (fehler) return <><div className="fehler">Einrichtung nicht möglich: {fehler}</div><Btn onClick={start}>Nochmal versuchen</Btn></>
  if (!totp) return <div className="laden">Lädt …</div>
  return <>
    <ol style={{ paddingLeft: 20 }}>
      <li>Eine Code-App auf dem Handy öffnen, z. B. Google Authenticator oder Microsoft Authenticator.</li>
      <li>Dort ein Konto hinzufügen und diesen Code scannen:</li>
    </ol>
    <img src={totp.qr} alt="QR-Code für die Code-App" width={190} height={190} style={{ background: '#fff', padding: 8, borderRadius: 8 }} />
    <details style={{ margin: '8px 0 14px' }}><summary>Scannen geht nicht?</summary><p className="mono" style={{ overflowWrap: 'anywhere' }}>{totp.geheim}</p></details>
    <CodeFeld code={code} setCode={setCode} onEnter={fertig} />
    <div className="actions" style={{ marginTop: 12 }}><Btn variant="primary" onClick={fertig} disabled={busy || code.length !== 6}>Bestätigen</Btn></div>
  </>
}

/** Nach dem Passwort: Code abfragen oder – wenn Pflicht – einrichten. Durchgesetzt wird das in der Datenbank (065). */
export function ZweiFaktorSperre({ stand, onFertig, abmelden }) {
  const [run, busy] = useAction()
  const [code, setCode] = useState('')
  const [notfall, setNotfall] = useState(false)
  const weiter = () => run(async () => {
    const f = (await faktoren()).filter((x) => x.status === 'verified')
    if (!f.length) throw new Error('Keine Code-App gefunden. Bitte neu anmelden.')
    let letzter
    for (const x of f) { try { await pruefen(x.id, code); letzter = null; break } catch (e) { letzter = e } }
    setCode('')
    if (letzter) throw letzter
    onFertig()
  })
  return (
    <div style={{ maxWidth: 480, margin: '60px auto', padding: 24 }} className="card">
      <h1 style={{ marginTop: 0 }}>{stand === 'einrichten' ? 'Zweite Anmeldestufe einrichten' : notfall ? 'Notfall-Code eingeben' : 'Code eingeben'}</h1>
      {stand === 'einrichten' ? <><p>Für diesen Betrieb ist sie Pflicht. Danach brauchst du beim Anmelden zusätzlich einen Code vom Handy.</p><Einrichten onFertig={onFertig} /></> : notfall ? <Suspense fallback={<div className="laden">Lädt …</div>}><NotfallAnmelden onFertig={onFertig} zurueck={() => setNotfall(false)} /></Suspense> : <>
        <p>Bitte den Code aus deiner Code-App eingeben.</p>
        <CodeFeld code={code} setCode={setCode} onEnter={weiter} />
        <div className="actions" style={{ marginTop: 12 }}><Btn variant="primary" onClick={weiter} disabled={busy || code.length !== 6}>Weiter</Btn></div>
        <p style={{ margin: '14px 0 0' }}><Btn className="small" onClick={() => setNotfall(true)}>Handy verloren?</Btn></p>
      </>}
      <Btn onClick={abmelden} style={{ marginTop: 8 }}>Abmelden</Btn>
    </div>
  )
}

/** Vor heiklen Aktionen (069): Code vom Handy oder, ohne zweite Stufe, das Passwort erneut abfragen */
export function AnmeldungBestaetigen({ email }) {
  const [run, busy] = useAction()
  const [frage, setFrage] = useState(null)
  const [wert, setWert] = useState('')
  const [codes, setCodes] = useState(null)
  useEffect(() => bestaetigungAnmelden((grund) => new Promise((res) => {
    setWert(''); setCodes(null); setFrage({ res, grund })
    faktoren().then((f) => setCodes(f.filter((x) => x.status === 'verified')), () => setCodes([]))
  })), [])
  if (!frage) return null
  const fertig = (ok) => { frage.res(ok); setFrage(null); setWert('') }
  const mitCode = codes?.length > 0
  const los = () => run(async () => {
    if (mitCode) {
      let letzter
      for (const x of codes) { try { await pruefen(x.id, wert); letzter = null; break } catch (e) { letzter = e } }
      if (letzter) { setWert(''); throw letzter }
    } else {
      const alt = sitzungsId((await supabase.auth.getSession()).data.session?.access_token)
      const { error } = await supabase.auth.signInWithPassword({ email, password: wert })
      if (error) { setWert(''); throw new Error(error.message === 'Invalid login credentials' ? 'Das Passwort stimmt nicht.' : error.message) }
      if (alt) await supabase.rpc('sitzung_beenden', { p_id: alt })   // sonst stünde dieses Gerät doppelt in der Liste
    }
    fertig(true)
  })
  return (
    <Modal title="Bist du es?" onClose={() => fertig(false)} footer={<><Btn onClick={() => fertig(false)}>Abbrechen</Btn><Btn variant="primary" onClick={los} disabled={busy || !codes || (mitCode ? wert.length !== 6 : !wert)}>Bestätigen</Btn></>}>
      <p style={{ marginTop: 0 }}>{frage.grund || 'Diese Aktion ist besonders geschützt. Deine letzte Anmeldung ist länger als 30 Minuten her.'}</p>
      {!codes ? <div className="laden">Lädt …</div> : mitCode ? <CodeFeld code={wert} setCode={setWert} onEnter={los} />
        : <Field label={`Passwort für ${email}`}><input type="password" value={wert} onChange={(e) => setWert(e.target.value)} autoComplete="current-password" autoFocus onKeyDown={(e) => e.key === 'Enter' && wert && !busy && los()} /></Field>}
    </Modal>
  )
}

/** Einstellungen → Zugänge: zweite Stufe für das eigene Konto */
export function ZweiFaktorEigen({ onChange }) {
  const [run, busy] = useAction()
  const dialog = useDialog()
  const [offen, setOffen] = useState(false)
  const state = useLoad(faktoren)
  const aktiv = (state.data || []).filter((f) => f.status === 'verified')
  const aus = () => run(async () => {
    if (!(await dialog.confirm('Zwei-Faktor-Anmeldung ausschalten? Dann reicht wieder das Passwort allein.', { ok: 'Ausschalten', danger: true }))) return false
    for (const f of aktiv) { const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id }); if (error) throw new Error(error.message) }
    await supabase.auth.refreshSession()
    state.reload(); onChange?.()
  }, 'Zwei-Faktor-Anmeldung ausgeschaltet')
  return <>
    <p style={{ margin: '0 0 8px' }}><strong>Dein Konto:</strong> {state.error ? 'Stand nicht lesbar' : !state.data ? 'lädt …' : aktiv.length ? 'Passwort und Code vom Handy' : 'nur Passwort'}</p>
    {state.data && (aktiv.length ? <Btn className="small" onClick={aus} disabled={busy}>Zwei-Faktor ausschalten</Btn> : <Btn variant="primary" onClick={() => setOffen(true)}>Zwei-Faktor einrichten</Btn>)}
    {offen && <Modal title="Zwei-Faktor einrichten" onClose={() => setOffen(false)} footer={<Btn onClick={() => setOffen(false)}>Abbrechen</Btn>}><Einrichten onFertig={() => { setOffen(false); state.reload(); onChange?.() }} /></Modal>}
  </>
}
