import { useState } from 'react'
import { supabase } from '../supabase'
import { Btn, Field } from '../ui'

export default function Login() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [fehler, setFehler] = useState('')
  const [busy, setBusy] = useState(false)

  const login = async (e) => {
    e.preventDefault()
    setBusy(true)
    setFehler('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw })
    if (error) setFehler(error.message === 'Invalid login credentials' ? 'E-Mail oder Passwort falsch.' : error.message)
    setBusy(false)
  }

  return (
    <div className="login">
      <form className="card" onSubmit={login}>
        <h1 style={{ marginBottom: 16 }}>🔧 Werkstatt</h1>
        {fehler && <div className="fehler">{fehler}</div>}
        <div style={{ display: 'grid', gap: 12 }}>
          <Field label="E-Mail"><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus required /></Field>
          <Field label="Passwort"><input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
          <Btn variant="primary" disabled={busy}>{busy ? 'Anmelden …' : 'Anmelden'}</Btn>
        </div>
      </form>
    </div>
  )
}
