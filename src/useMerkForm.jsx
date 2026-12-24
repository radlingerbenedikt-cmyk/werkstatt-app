import { useEffect, useRef, useState } from 'react'
import { Btn, useDialog, useForm } from './ui'
import { auflegen, gemerkt, merken, unterschiede } from './lib/ungespeichert'

/** Wie useForm, aber für ganze Seiten: Angefangenes überlebt den Seitenwechsel, vor dem Neuladen fragt der Browser nach. */
export function useMerkForm(name, datensatz) {
  const [start] = useState(() => auflegen(datensatz, gemerkt(name)))
  const [f, set, setF] = useForm(start.f), [basis, setBasis] = useState(start.alt)
  const zuletzt = useRef(); zuletzt.current = f
  const u = unterschiede(f, basis), offen = Object.keys(u).length
  useEffect(() => { merken(name, u) })
  useEffect(() => {
    if (!offen) return
    const h = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [offen > 0])   // eslint-disable-line react-hooks/exhaustive-deps
  return { f, set, setF, offen, alt: start.alt, verwerfen: () => setF(basis), gespeichert: (stand) => setBasis(stand) }
}

export function Ungespeichert({ offen, verwerfen, speichern, busy }) {
  const dialog = useDialog()
  if (!offen) return null
  const weg = async () => { if (await dialog.confirm('Alle Änderungen auf dieser Seite verwerfen, die noch nicht gespeichert sind?', { ok: 'Verwerfen', danger: true })) verwerfen() }
  return (
    <div className="hinweis ungespeichert" role="status">
      <span>{offen === 1 ? 'Eine Änderung ist' : `${offen} Änderungen sind`} noch nicht gespeichert.</span>
      <span className="actions"><Btn onClick={weg} disabled={busy}>Verwerfen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Jetzt speichern</Btn></span>
    </div>
  )
}
