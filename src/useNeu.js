import { useRef } from 'react'
import { supabase, q } from './supabase'
import { neuAnleger } from './lib/neuanlegen'

/** Formular für einen neuen Eintrag: `const anlegen = useNeu('kunde')`, dann `await anlegen(werte)` → gespeicherter Datensatz */
export function useNeu(tabelle) {
  const los = useRef(null)
  los.current ||= neuAnleger({
    finden: async (id) => (await q(supabase.from(tabelle).select('id').eq('id', id)))[0],
    einfuegen: (werte) => q(supabase.from(tabelle).insert(werte).select().single()),
    aendern: (id, werte) => q(supabase.from(tabelle).update(werte).eq('id', id).select().single()),
  })
  return los.current
}
