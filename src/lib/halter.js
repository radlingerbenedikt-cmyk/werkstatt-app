// iPad-Cockpit: Das Gerät steht im Halter in der Halle. Das Menü liegt als Schublade links oder rechts,
// der Bildschirm bleibt an und gescannt wird mit der Kamera, die zum Nutzer zeigt. Je Gerät gemerkt.
import { useSyncExternalStore } from 'react'

const KEY = 'werkstatt-cockpit', hoerer = new Set()
/** Am Handy gibt es kein Cockpit: Dort sitzt das Menü schon unten */
export const BREIT = '(min-width: 700px)'
export const cockpitGueltig = (g) => ({
  an: g?.an === true,
  seite: g?.seite === 'rechts' ? 'rechts' : 'links',
  kamera: ['vorne', 'hinten'].includes(g?.kamera) ? g.kamera : 'vorne',   // im Cockpit
  kameraSonst: ['vorne', 'hinten'].includes(g?.kameraSonst) ? g.kameraSonst : 'hinten',
})
let stand = null
export function cockpit() {
  if (stand) return stand
  let g = null
  try { g = JSON.parse(localStorage.getItem(KEY)) } catch { /* kein Speicher oder unlesbar */ }
  return (stand = cockpitGueltig(g))
}
export function setCockpit(neu) {
  stand = cockpitGueltig({ ...cockpit(), ...neu })
  try { localStorage.setItem(KEY, JSON.stringify(stand)) } catch { /* gilt dann bis zum Schließen */ }
  hoerer.forEach((f) => f())
}
const breitJetzt = () => typeof window !== 'undefined' && !!window.matchMedia?.(BREIT).matches
export const cockpitAn = () => cockpit().an && breitJetzt()
export const useCockpit = () => useSyncExternalStore((f) => { hoerer.add(f); return () => hoerer.delete(f) }, cockpit)
export const useBreit = () => useSyncExternalStore((f) => { const m = window.matchMedia(BREIT); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, breitJetzt)

/* ---------- Kamera im Scanner ---------- */
export const kameraWahl = () => (cockpitAn() ? cockpit().kamera : cockpit().kameraSonst)
export const kameraMerken = (k) => setCockpit(cockpitAn() ? { kamera: k } : { kameraSonst: k })
/** Frontkamera: feste Schärfe, also mehr Bildpunkte verlangen. Alles nur als Wunsch, sonst scheitert ein Gerät mit einer Kamera */
export const kameraWunsch = (k) => (k === 'vorne'
  ? { video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } } }
  : { video: { facingMode: 'environment' } })
/** Gespiegelt wird nur die Anzeige und nur, wenn die Kamera wirklich zum Nutzer zeigt. Gelesen wird das echte Bild */
export const gespiegelt = (wahl, echt) => (echt ? echt === 'user' : wahl === 'vorne')
