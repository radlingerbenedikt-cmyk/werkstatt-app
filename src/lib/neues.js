import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { istOffline } from './offline'

/** Welche Zahl steht an welchem Menüpunkt? */
export const ZAEHLER = { '/neues': 'neues', '/posteingang': 'posteingang', '/chat': 'chat', '/plan': 'plan', '/tickets': 'tickets', '/datenschutz': 'datenschutz' }
export const zahlFuer = (stand, pfad) => Number(stand?.[ZAEHLER[pfad]]) || 0
/** Summe über alle Seiten eines Menüpunkts */
export const zahlSumme = (stand, seiten) => seiten.reduce((s, [p]) => s + zahlFuer(stand, p), 0)
export const zahlText = (n) => (n > 99 ? '99+' : String(n))

let stand = {}, uhr = null
const hoerer = new Set()

/** Sofort nachsehen, z. B. nachdem etwas erledigt wurde */
export async function neuesAktualisieren() {
  if (istOffline()) return
  let { data, error } = await supabase.rpc('neues_zaehler')
  if (error?.code === 'PGRST202') {   // Migration 071 fehlt noch: wenigstens der Chat
    const r = await supabase.from('nachricht').select('id').eq('von', 'kunde').is('gelesen_am', null)
    error = r.error; data = { chat: r.data?.length || 0 }
  }
  if (error || !data) return
  stand = data
  hoerer.forEach((f) => f(stand))
}

/** Zähler fürs Menü: alle 20 Sekunden, beim Seitenwechsel und bei der Rückkehr zur App */
export function useNeues(pfad) {
  const [s, setS] = useState(stand)
  useEffect(() => {
    hoerer.add(setS)
    const sichtbar = () => { if (!document.hidden) neuesAktualisieren().catch(() => {}) }
    document.addEventListener('visibilitychange', sichtbar)
    uhr ||= setInterval(() => neuesAktualisieren().catch(() => {}), 20000)
    return () => {
      hoerer.delete(setS); document.removeEventListener('visibilitychange', sichtbar)
      if (!hoerer.size) { clearInterval(uhr); uhr = null }
    }
  }, [])
  useEffect(() => { neuesAktualisieren().catch(() => {}) }, [pfad])
  // Zahl auch im Browser-Tab und am App-Symbol
  const neu = Number(s.neues) || 0
  useEffect(() => {
    document.title = document.title.replace(/^\(\d+\+?\) /, '')
    if (neu) document.title = `(${zahlText(neu)}) ${document.title}`
    try { (neu ? navigator.setAppBadge?.(neu) : navigator.clearAppBadge?.())?.catch?.(() => {}) } catch { /* nicht unterstützt */ }
  }, [neu])
  return s
}
