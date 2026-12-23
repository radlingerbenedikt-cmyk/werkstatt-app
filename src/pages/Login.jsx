import { useEffect, useState } from 'react'
import Icon from '../Icon'
import { rueckkehr, rueckkehrFertig, supabase } from '../supabase'
import { passwortFehler } from '../lib/passwort'
import { Btn, Field, lesbar } from '../ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [fehler, setFehler] = useState(rueckkehr === 'abgelaufen' ? 'Der Link ist abgelaufen oder wurde schon benutzt. Bitte unten einen neuen anfordern.' : '')
  const [vergessen, setVergessen] = useState(rueckkehr === 'abgelaufen')
  const [gesendet, setGesendet] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { rueckkehrFertig() }, [])

  const login = async () => {
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw })
    if (error) setFehler(error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch.' : lesbar(error.message))
  }
  const anfordern = async () => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname })
    if (error) setFehler(passwortFehler(lesbar(error.message)))
    else setGesendet(true)
  }
  const los = async (e) => {
    e.preventDefault()
    setBusy(true)
    setFehler('')
    try { await (vergessen ? anfordern() : login()) } catch (x) { setFehler(lesbar(x?.message || String(x))) } finally { setBusy(false) }
  }
  const wechsel = () => { setVergessen(!vergessen); setGesendet(false); setFehler('') }

  return (
    <main className="login">
      <form className="card" onSubmit={los}>
        <h1 style={{ marginBottom: 16 }}><Icon name="auftrag" /> Werkstatt</h1>
        {fehler && <div className="fehler" role="alert">{fehler}</div>}
        {gesendet
          ? <div className="hinweis" role="status">Wenn es zu dieser Adresse ein Konto gibt, kommt gleich eine E-Mail mit einem Link. Bitte auch im Spam-Ordner nachsehen. Der Link gilt nur kurze Zeit und nur einmal.</div>
          : <div style={{ display: 'grid', gap: 12 }}>
            <Field label="E-Mail"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoFocus required /></Field>
            {!vergessen && <Field label="Passwort"><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required /></Field>}
            {vergessen ? <Btn variant="primary" disabled={busy}>{busy ? 'Sende …' : 'Link zum Zurücksetzen schicken'}</Btn> : <Btn variant="primary" disabled={busy}>{busy ? 'Anmelden …' : 'Anmelden'}</Btn>}
          </div>}
        <button type="button" className="link" style={{ marginTop: 14, minHeight: 44 }} onClick={wechsel}>{vergessen ? '← Zur Anmeldung' : 'Zugang vergessen?'}</button>
      </form>
    </main>
  )
}
