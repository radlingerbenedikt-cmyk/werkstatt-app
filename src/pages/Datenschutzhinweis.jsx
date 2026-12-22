import { rpc } from '../supabase'
import { Loading, useLoad } from '../ui'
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
          {hinweisAbschnitte(state.data).map(([t, x]) => <section key={t}><h2 style={{ margin: '22px 0 6px' }}>{t}</h2><p style={{ margin: 0, whiteSpace: 'pre-line' }}>{x}</p></section>)}
          {/^https:\/\//.test(state.data.url || '') && <p><a href={state.data.url} target="_blank" rel="noreferrer noopener">Ausführliche Datenschutzerklärung</a></p>}
        </>}
      </main>
    </div>
  )
}

export const DatenschutzLink = () => <p style={{ textAlign: 'center', margin: '18px 0 0', fontSize: '.85rem' }}><a href="#/datenschutz-hinweis" target="_blank" rel="noreferrer noopener">Datenschutz</a></p>
