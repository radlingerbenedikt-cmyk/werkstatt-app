import { useSyncExternalStore } from 'react'
import { rpc } from './supabase'
import { leer, normalisieren } from './lib/ordnung'

/** Eigene Ordnung: sofort auf dem Gerät, dann im Konto (Migration 112). Der neuere Stand gilt; ohne Netz oder Migration bleibt sie auf dem Gerät */
let konto = null, stand = leer(), uhr = null
const hoerer = new Set(), melden = () => hoerer.forEach((f) => f())
const schluessel = () => `werkstatt.ordnung.v1:${konto}`
const lokal = (s) => { stand = s; try { localStorage.setItem(schluessel(), JSON.stringify(s)) } catch { /* dann nur im Konto */ } melden() }
const senden = () => { uhr = null; rpc('ordnung_speichern', { p_daten: stand }).catch(() => { /* beim nächsten Start noch einmal */ }) }

export function ordnungStart(id) {
  if (konto === id) return
  clearTimeout(uhr); konto = id
  try { stand = normalisieren(JSON.parse(localStorage.getItem(schluessel()))) } catch { stand = leer() }
  melden()
  rpc('ordnung_lesen').then((s) => {
    if (konto !== id) return
    if (s && Number(s.z) > stand.z) lokal(normalisieren(s)); else if (stand.z > (Number(s?.z) || 0)) senden()
  }).catch(() => { /* Stand vom Gerät */ })
}
export function ordnungSetzen(f) { lokal(normalisieren({ ...f(stand), z: Date.now() })); clearTimeout(uhr); uhr = setTimeout(senden, 800) }
const hoeren = (f) => { hoerer.add(f); return () => hoerer.delete(f) }
export const useOrdnungStand = () => useSyncExternalStore(hoeren, () => stand)
