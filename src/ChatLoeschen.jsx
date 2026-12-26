import { useState } from 'react'
import { rpc } from './supabase'
import { useRechte } from './Rechte'
import { Btn, Field, Modal, useAction } from './ui'

const GRUENDE = ['Wunsch des Kunden', 'Wird nicht mehr gebraucht', 'Falsche oder private Inhalte']

/** Löscht einen ganzen Chat endgültig (Migration 105). wahl: { p_kunde } | { p_auftrag } | { p_allgemein: true } */
export default function ChatLoeschen({ wahl, name, onFertig }) {
  const darf = useRechte(), [run, busy] = useAction()
  const [f, setF] = useState(null)
  if (!darf('loeschen')) return null
  const los = () => run(async () => {
    try { await rpc('chat_loeschen', { ...wahl, p_grund: f.grund.trim() }) }
    catch (e) { throw /PGRST202|schema cache|does not exist/i.test(e.message) ? new Error('Dafür fehlt noch Migration 105 in der Datenbank.') : e }
    setF(null); onFertig()
  }, 'Chat gelöscht')
  return <>
    <Btn className="small" onClick={() => setF({ grund: '', sicher: false })}>Chat löschen …</Btn>
    {f && <Modal title={`${name} löschen`} onClose={() => setF(null)} footer={<><Btn onClick={() => setF(null)}>Abbrechen</Btn><Btn variant="danger" disabled={busy || f.grund.trim().length < 3 || !f.sicher} onClick={los}>Endgültig löschen</Btn></>}>
      <p style={{ marginTop: 0 }}>Alle Nachrichten und Bilder in diesem Chat werden gelöscht, auch die Vorschau in den Neuigkeiten. In der Nachtsicherung verschwinden sie, sobald die alten Sicherungen ablaufen.</p>
      <p>Übrig bleibt ein Vermerk im Datenschutz-Bereich: wer, wann, wie viele Nachrichten und der Grund. Der Inhalt steht dort nicht.</p>
      <div className="hinweis">Steht im Chat eine Zusage zu Preis oder Umfang? Solche Absprachen können aufbewahrungspflichtig sein. Bitte vorher in den Auftrag übernehmen.</div>
      <Field label="Grund" wide><input list="chat-gruende" value={f.grund} maxLength={300} onChange={(e) => setF({ ...f, grund: e.target.value })} placeholder="z. B. Wunsch des Kunden" /></Field>
      <datalist id="chat-gruende">{GRUENDE.map((g) => <option key={g} value={g} />)}</datalist>
      <label className="field check" style={{ marginTop: 10 }}><input type="checkbox" checked={f.sicher} onChange={(e) => setF({ ...f, sicher: e.target.checked })} /><span>Mir ist klar, dass sich das nicht rückgängig machen lässt.</span></label>
    </Modal>}
  </>
}
