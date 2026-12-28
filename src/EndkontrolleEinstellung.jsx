import { useState } from 'react'
import { supabase, q } from './supabase'
import { useFirma } from './App'
import { Btn, Card, Field, useAction } from './ui'
import { PUNKTE, punkteLesen } from './lib/endkontrolle'

/** Einstellungen → Werkstatt einrichten: Was wird geprüft, bevor ein Auto „Fertig“ ist? */
export default function EndkontrolleEinstellung() {
  const { firma, reloadFirma } = useFirma()
  const [run, busy] = useAction()
  const alt = (firma?.endkontrolle || []).join('\n')
  const [text, setText] = useState(alt)
  if (!firma || !('endkontrolle' in firma)) return null   // Migration 116 fehlt noch
  const speichern = () => run(async () => {
    const l = punkteLesen(text)
    await q(supabase.from('firma').update({ endkontrolle: l }).eq('id', firma.id).select('id'))
    await reloadFirma(); setText(l.join('\n'))
  }, 'Endkontrolle gespeichert')
  return (
    <Card title="Endkontrolle vor „Fertig“" actions={<Btn variant="primary" onClick={speichern} disabled={busy || text === alt}>Speichern</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>Diese Punkte fragt die App ab, bevor ein Auto auf „Fertig“ geht. Wer geprüft hat und wann, steht dann im Auftrag.</p>
      <Field label="Ein Punkt je Zeile" hint="Leer lassen: keine Endkontrolle. Höchstens 20 Punkte." wide><textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      {!text.trim() && <Btn className="small" onClick={() => setText(PUNKTE.join('\n'))}>Vorschlag einsetzen</Btn>}
    </Card>
  )
}
