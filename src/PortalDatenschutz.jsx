import { rpc } from './supabase'
import { useAction, useLoad } from './ui'
import { datum } from './lib/format'
import { Klapp } from './PortalTeil'
import { EINWILLIGUNG_TEXT } from './lib/datenschutz'

/** Kunde entscheidet selbst über Werbung. Nichts ist vorangekreuzt, Zurücknehmen geht mit demselben Klick (Migration 105) */
export default function PortalDatenschutz({ token, firma }) {
  const [run, busy] = useAction()
  const state = useLoad(() => rpc('portal_einwilligungen', { p_token: token }).catch(() => null), [token])
  if (!state.data) return null
  const wer = firma || 'die Werkstatt'
  const setzen = (zweck, an) => run(async () => {
    await rpc('portal_einwilligung', { p_token: token, p_zweck: zweck, p_an: an, p_text: an ? EINWILLIGUNG_TEXT[zweck](wer) : null }); state.reload()
  }, an ? 'Danke, gespeichert' : 'Zurückgenommen. Sie bekommen keine Werbung mehr.')
  return (
    <Klapp icon="schluessel" titel="Ihre Daten, Ihre Wahl" className="portal-einwilligung">
      <p>Für Ihren Auftrag brauchen wir keine Einwilligung. Werbung bekommen Sie nur, wenn Sie das hier ankreuzen. Es ist freiwillig, und Sie können es jederzeit wieder ausschalten.</p>
      {Object.entries(EINWILLIGUNG_TEXT).map(([k, text]) => (
        <label key={k} className="field check"><input type="checkbox" checked={!!state.data[k]} disabled={busy || state.loading} onChange={(e) => setzen(k, e.target.checked)} />
          <span>{text(wer)}{state.data[k] && <small className="muted"> Seit {datum(state.data[k])}.</small>}</span></label>
      ))}
      <p className="muted">Wie wir mit Ihren Daten umgehen, steht unten unter „Datenschutz“.</p>
    </Klapp>
  )
}
