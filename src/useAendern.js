import { useEffect, useRef } from 'react'
import { supabase, q } from './supabase'
import { useDialog } from './ui'
import { aendernMit } from './lib/aendern'

/**
 * Bestehenden Datensatz aus einem Formular speichern: nur geänderte Felder, mit Rückfrage, wenn jemand anderes schneller war.
 * alt = Datensatz beim Öffnen. Ergebnis: gespeicherter Datensatz oder false (abgebrochen, dann im Formular `return false`).
 */
export function useAendern(alt) {
  const dialog = useDialog()
  const basis = useRef(alt), da = useRef(true)
  useEffect(() => { da.current = true; return () => { da.current = false } }, [])
  return async (tabelle, neu, immer, stand) => {
    if (stand) basis.current = stand   // für Seiten, die einzelne Felder speichern und sich dazwischen neu laden
    const id = basis.current?.id ?? alt?.id
    const r = await aendernMit({
      lesen: async () => (await q(supabase.from(tabelle).select('*').eq('id', id)))[0],
      schreiben: (werte) => q(supabase.from(tabelle).update(werte).eq('id', id).select().single()),
    }, basis.current, neu, (text) => dialog.confirm(text, { ok: 'Meine speichern', title: 'Gleichzeitig geändert' }), immer)
    if (r) basis.current = r
    if (r && !da.current) window.dispatchEvent(new Event('werkstatt-neu-laden'))   // Seite schon verlassen: Wer inzwischen zurück ist, hat noch den alten Stand geladen
    return r
  }
}
