import { rpc } from './supabase'
import { Btn, useAction, useDialog } from './ui'
import { useRechte } from './Rechte'

/** Unbenutztes löschen (Migration 114). Hängt schon etwas daran, lehnt die Datenbank ab und sagt, warum */
export default function LoeschKnopf({ art, id, name, text = 'Löschen', klein, onWeg }) {
  const darf = useRechte(), dialog = useDialog()
  const [run, busy] = useAction()
  if (!darf('loeschen')) return null
  const los = async () => {
    if (!(await dialog.confirm(`${name} endgültig löschen? Das geht nur, solange nichts daran hängt.`, { title: `${text}?`, ok: text, danger: true }))) return false
    run(async () => {
      await rpc('unbenutzt_loeschen', { p_art: art, p_id: id }).catch((e) => { throw e.code === 'PGRST202' ? new Error('Löschen ist noch nicht freigeschaltet: In der Datenbank fehlt Migration 114.') : e })
      await onWeg?.()
    }, `${name} gelöscht`)
  }
  return <Btn className={klein ? 'small' : ''} variant="danger" onClick={los} disabled={busy}>{text}</Btn>
}
