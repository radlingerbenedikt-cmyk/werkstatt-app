import { useState } from 'react'
import { supabase, rueckkehrFertig } from './supabase'
import { bestaetigen } from './lib/anmeldung'
import { MIN_LAENGE, passwortFehler, passwortPruefen } from './lib/passwort'
import { Btn, Field, Modal, useAction, useLoad } from './ui'

function Felder({ neu, setNeu, nochmal, setNochmal, email }) {
  return <div style={{ display: 'grid', gap: 12 }}>
    <input type="email" value={email || ''} readOnly autoComplete="username" hidden />
    <Field label={`Neues Passwort (mindestens ${MIN_LAENGE} Zeichen)`}><input type="password" value={neu} onChange={(e) => setNeu(e.target.value)} autoComplete="new-password" autoFocus /></Field>
    <Field label="Neues Passwort wiederholen"><input type="password" value={nochmal} onChange={(e) => setNochmal(e.target.value)} autoComplete="new-password" /></Field>
  </div>
}
async function setzen(neu, nochmal, email) {
  const grund = passwortPruefen(neu, nochmal, email)
  if (grund) throw new Error(grund)
  const { error } = await supabase.auth.updateUser({ password: neu })
  if (error) throw new Error(passwortFehler(error.message))
  // Wer das alte Passwort kannte, fliegt auf allen anderen Geräten raus
  const { error: e2 } = await supabase.auth.signOut({ scope: 'others' })
  if (e2) throw new Error('Das Passwort ist geändert, aber andere Geräte konnten nicht abgemeldet werden. Bitte unter Zugänge prüfen.')
}

/** Nach dem Link aus der „Passwort vergessen“-Mail: erst neues Passwort, dann die App */
export function PasswortNeu({ email, onFertig, abmelden }) {
  const [run, busy] = useAction()
  const [neu, setNeu] = useState(''), [nochmal, setNochmal] = useState('')
  const los = (e) => { e.preventDefault(); run(async () => { await setzen(neu, nochmal, email); rueckkehrFertig(); window.location.hash = '#/'; onFertig() }, 'Neues Passwort gespeichert') }
  return (
    <main className="login">
      <form className="card" onSubmit={los}>
        <h1 style={{ marginBottom: 8 }}>Neues Passwort</h1>
        <p className="muted" style={{ marginTop: 0 }}>Für {email}. Danach sind alle anderen Geräte abgemeldet.</p>
        <Felder {...{ neu, setNeu, nochmal, setNochmal, email }} />
        <div className="actions" style={{ marginTop: 14 }}><Btn variant="primary" type="submit" disabled={busy}>Speichern</Btn><Btn type="button" onClick={() => { rueckkehrFertig(); abmelden() }}>Abbrechen</Btn></div>
      </form>
    </main>
  )
}

/** Einstellungen → Zugänge: eigenes Passwort ändern */
export function PasswortAendern() {
  const email = useLoad(async () => (await supabase.auth.getSession()).data.session?.user?.email || '').data || ''
  const [run, busy] = useAction()
  const [offen, setOffen] = useState(false)
  const [neu, setNeu] = useState(''), [nochmal, setNochmal] = useState('')
  const zu = () => { setOffen(false); setNeu(''); setNochmal('') }
  const los = () => run(async () => {
    const grund = passwortPruefen(neu, nochmal, email)
    if (grund) throw new Error(grund)
    if (!(await bestaetigen('Bevor sich dein Passwort ändert, bestätige bitte, dass du es bist.'))) return false
    await setzen(neu, nochmal, email)
    zu()
  }, 'Passwort geändert, andere Geräte abgemeldet')
  return <>
    <Btn className="small" onClick={() => setOffen(true)}>Passwort ändern</Btn>
    {offen && <Modal title="Passwort ändern" onClose={zu} footer={<><Btn onClick={zu}>Abbrechen</Btn><Btn variant="primary" onClick={los} disabled={busy || !neu}>Passwort speichern</Btn></>}>
      <Felder {...{ neu, setNeu, nochmal, setNochmal, email }} />
    </Modal>}
  </>
}
