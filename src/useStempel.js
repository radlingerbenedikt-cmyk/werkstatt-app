import { useEffect, useSyncExternalStore, useState } from 'react'
import { supabase, q, rpc } from './supabase'

/** Ein gemeinsamer Stand für Leiste, Übersicht, Tafel und Stempeluhr. Aktualisiert sich alle 30 Sekunden und nach jedem Stempeln. */
let stand = { liste: [], auftraege: {}, geladen: false }
let holt = null, nochmal = null
const hoerer = new Set()
const setzen = (n) => { stand = n; hoerer.forEach((f) => f()) }

async function holen() {
  let liste = await rpc('stempel_liste')
  // Wozu die Zeit gehört, steht seit Migration 113 am Stempel. Ohne sie bleibt es beim Auftrag
  const erster = liste.reduce((m, z) => (!m || z.start < m ? z.start : m), null)
  const wozu = erster ? await q(supabase.from('auftrag_zeit').select('id, position_id, arbeit').gte('start', erster).not('arbeit', 'is', null).limit(1000)).catch(() => []) : []
  if (wozu.length) { const m = new Map(wozu.map((z) => [z.id, z])); liste = liste.map((z) => ({ ...z, ...m.get(z.id) })) }
  const ids = [...new Set(liste.map((z) => z.auftrag_id))]
  const l = ids.length ? await q(supabase.from('auftrag').select('id, auftragsnr, status, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)').in('id', ids)) : []
  setzen({ liste, auftraege: Object.fromEntries(l.map((a) => [a.id, a])), geladen: true })
}
export function stempelLaden() {
  if (holt) return nochmal ||= holt.then(() => { nochmal = null; return stempelLaden() })   // der laufende Abruf kennt die neue Buchung vielleicht noch nicht: auf den nächsten warten
  // Ohne Netz oder vor Migration 098 bleibt der letzte Stand stehen
  holt = holen().catch(() => {}).finally(() => { holt = null })
  return holt
}

let uhr = 0
const sehen = () => { if (!document.hidden) stempelLaden() }
function hoeren(f) {
  hoerer.add(f)
  if (hoerer.size === 1) {
    stempelLaden(); uhr = setInterval(sehen, 30000)
    window.addEventListener('werkstatt-stempel', stempelLaden); window.addEventListener('focus', sehen)
  }
  return () => {
    hoerer.delete(f)
    if (!hoerer.size) { clearInterval(uhr); window.removeEventListener('werkstatt-stempel', stempelLaden); window.removeEventListener('focus', sehen) }
  }
}

/** { liste, auftraege, geladen, jetzt } – jetzt läuft mit, solange jemand eingestempelt ist */
export default function useStempel() {
  const s = useSyncExternalStore(hoeren, () => stand)
  const [jetzt, setJetzt] = useState(() => new Date())
  const laeuft = s.liste.some((z) => !z.ende)
  useEffect(() => { setJetzt(new Date()); if (!laeuft) return; const t = setInterval(() => setJetzt(new Date()), 15000); return () => clearInterval(t) }, [s, laeuft])
  return { ...s, jetzt }
}
