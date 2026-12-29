import { rpc } from '../supabase'
import { Loading, useLoad } from '../ui'
import { RechtLinks } from './Rechtliches'
import { hinweisAbschnitte } from '../lib/datenschutz'

/** Öffentliche Seite: Datenschutzhinweis der Werkstatt (Art. 13 DSGVO) */
export default function Datenschutzhinweis() {
  const state = useLoad(() => rpc('datenschutz_angaben'))
  return (
    <div className="freigabe-seite">
      <main className="freigabe-box">
        <h1 style={{ marginBottom: 4 }}>Datenschutz</h1>
        <Loading state={state} />
        {state.data && <>
          {hinweisAbschnitte(state.data).map(([t, x, wichtig]) => <section key={t} className={wichtig ? 'recht-wichtig' : undefined}><h2 style={{ margin: wichtig ? '0 0 6px' : '22px 0 6px' }}>{t}</h2><p style={{ margin: 0, whiteSpace: 'pre-line' }}>{x}</p></section>)}
          {/^https:\/\//.test(state.data.url || '') && <p><a href={state.data.url} target="_blank" rel="noreferrer noopener">Ausführliche Datenschutzerklärung</a></p>}
        </>}
        <RechtLinks />
      </main>
    </div>
  )
}
