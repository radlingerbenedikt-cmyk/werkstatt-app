import { useState } from 'react'
import { supabase, rpc, demoMode } from '../supabase'
import { Btn, Loading, useAction, useLoad } from '../ui'
import { download, zeitText } from '../lib/format'
import { alsText, belehrung, impressumAbschnitte } from '../../supabase/functions/_shared/recht.js'

let angaben
/** Firmenangaben einmal je Seitenaufruf laden; null, solange Migration 068 fehlt */
const angabenLaden = () => (angaben ||= rpc('impressum_angaben').catch(() => { angaben = null; return null }))

/** Bestätigung per E-Mail anstoßen (Edge Function). true = verschickt */
export async function bestaetigungAnstossen(art, id) {
  if (demoMode) return false
  const { data, error } = await supabase.functions.invoke('kunden-bestaetigung', { body: { art, id } })
  return !error && data?.ok === true
}

export const Abschnitte = ({ teile }) => teile.map(([t, x]) => <section key={t}><h2 style={{ margin: '22px 0 6px' }}>{t}</h2><p style={{ margin: 0, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{x}</p></section>)

export function RechtLinks({ token }) {
  const { data } = useLoad(angabenLaden)
  const neu = { target: '_blank', rel: 'noreferrer noopener' }
  return (
    <p className="recht-links">
      <a href="#/impressum" {...neu}>Impressum</a> <a href="#/datenschutz-hinweis" {...neu}>Datenschutz</a>
      {data?.widerruf && <> <a href={`#/widerruf${token ? `/${token}` : ''}`}><b>Vertrag widerrufen</b></a></>}
    </p>
  )
}

export function Impressum() {
  const state = useLoad(() => rpc('impressum_angaben'))
  return (
    <div className="freigabe-seite"><main className="freigabe-box">
      <h1 style={{ marginBottom: 4 }}>Impressum</h1>
      {demoMode && <p className="hinweis">Demo: Diese Werkstatt ist erfunden.</p>}
      <Loading state={state} />
      {state.data && <Abschnitte teile={impressumAbschnitte(state.data)} />}
    </main></div>
  )
}

/** Online-Widerruf (§ 356a BGB): Angaben eintragen, dann „Widerruf bestätigen“. Ohne Anmeldung erreichbar. */
export function Widerruf({ token }) {
  const [run, busy] = useAction()
  const [f, setF] = useState({ name: '', vertrag: '', email: '' })
  const [pruefen, setPruefen] = useState(false)
  const [fertig, setFertig] = useState(null)
  const state = useLoad(async () => {
    const [firma, d] = await Promise.all([rpc('impressum_angaben'), token ? rpc('freigabe_lesen', { p_token: token }).catch(() => null) : null])
    // Den Namen nennt der Link nicht mehr (Migration 118), den trägt der Kunde selbst ein
    if (d) setF((x) => ({ ...x, vertrag: `Auftrag ${d.auftragsnr}: ${d.text}`.replace(/\s+/g, ' ').slice(0, 300) }))
    return firma
  }, [token])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const F = state.data || {}
  const senden = () => run(async () => {
    const w = await rpc('widerruf_erklaeren', { p_name: f.name, p_vertrag: f.vertrag, p_email: f.email, p_token: token || null })
    setFertig({ ...w, mail: null })
    const mail = await bestaetigungAnstossen('widerruf', w.id).catch(() => false)
    setFertig({ ...w, mail })
  })
  const quittung = () => download(`Widerruf\n\nAn: ${F.name}\nEingang: ${zeitText(fertig.eingang_am, { dateStyle: 'medium', timeStyle: 'medium' })} Uhr\nName: ${f.name}\nWiderrufener Vertrag: ${f.vertrag}\nE-Mail: ${f.email}\n`, 'widerruf.txt', 'text/plain;charset=utf-8')
  return (
    <div className="freigabe-seite"><main className="freigabe-box">
      <div className="muted">{F.name}</div>
      <h1 style={{ margin: '4px 0 12px' }}>Vertrag widerrufen</h1>
      <Loading state={state} />
      {fertig ? <>
        <div className="info" role="status">✔ Ihr Widerruf ist am {zeitText(fertig.eingang_am, { dateStyle: 'medium', timeStyle: 'medium' })} Uhr eingegangen.</div>
        <p>{fertig.mail === null ? 'Die Bestätigung wird verschickt …' : fertig.mail ? `Die Eingangsbestätigung haben wir an ${f.email} geschickt.` : demoMode ? 'Demo: Es wird keine E-Mail verschickt.' : `Die Eingangsbestätigung an ${f.email} folgt.`}</p>
        <Btn className="gross" onClick={quittung}>Nachweis speichern</Btn>
      </> : state.data && !pruefen ? <form onSubmit={(e) => { e.preventDefault(); setPruefen(true) }}>
        <p>Für Verträge, die Sie als Privatperson online mit uns geschlossen haben. Einen Grund müssen Sie nicht nennen.</p>
        <label className="field"><span>Ihr Name</span><input required maxLength={100} value={f.name} onChange={set('name')} autoComplete="name" /></label>
        <label className="field"><span>Welcher Vertrag?</span><textarea required rows={3} maxLength={300} value={f.vertrag} onChange={set('vertrag')} placeholder="z. B. Auftragsnummer, Kennzeichen, Datum" /></label>
        <label className="field"><span>E-Mail für die Eingangsbestätigung</span><input required type="email" maxLength={200} value={f.email} onChange={set('email')} autoComplete="email" /></label>
        <button className="btn primary gross" style={{ marginTop: 14 }}>Weiter</button>
      </form> : state.data && <>
        <p>Ich widerrufe den folgenden Vertrag:</p>
        <dl className="kv"><dt>Vertrag</dt><dd style={{ overflowWrap: 'anywhere' }}>{f.vertrag}</dd><dt>Name</dt><dd>{f.name}</dd><dt>E-Mail</dt><dd style={{ overflowWrap: 'anywhere' }}>{f.email}</dd></dl>
        <div className="freigabe-knoepfe"><Btn variant="primary" className="gross" disabled={busy} onClick={senden}>Widerruf bestätigen</Btn><Btn className="gross" disabled={busy} onClick={() => setPruefen(false)}>Zurück</Btn></div>
      </>}
      <RechtLinks />
    </main></div>
  )
}

/** Belehrung zum Aufklappen, mit Speichern */
export function Belehrung() {
  const { data } = useLoad(angabenLaden)
  if (!data) return null
  const teile = belehrung(data)
  return (
    <details className="aufklapp" style={{ margin: '14px 0' }}><summary>Widerrufsbelehrung für Verbraucher</summary>
      <Abschnitte teile={teile} />
      <Btn className="small" onClick={() => download(alsText(teile), 'widerrufsbelehrung.txt', 'text/plain;charset=utf-8')}>Speichern</Btn>
    </details>
  )
}
