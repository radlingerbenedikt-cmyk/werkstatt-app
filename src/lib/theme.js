import { normalisiereTheme } from './design.js'
import { SKINS, skinVon } from './skins.js'
import { farbeGueltig, firmenToene } from './firmenfarbe.js'
/**
 * Darstellung: 'auto' (wie das Gerät), 'hell' oder 'dunkel'.
 * Wird pro Gerät gespeichert und vor dem ersten Zeichnen gesetzt (kein Aufblitzen).
 */
const KEY = 'werkstatt-theme'
const SKIN = 'werkstatt-skin'
const FARBE = 'werkstatt-firmenfarbe'
const hoerer = new Set()

export function themeWahl() {
  try { return normalisiereTheme(localStorage.getItem(KEY)) } catch { return 'auto' }
}

/** Gewählter Skin (Aussehen), auch pro Gerät */
export function skinWahl() {
  try { return skinVon(localStorage.getItem(SKIN)).key } catch { return SKINS[0].key }
}
/** Eigene Firmenfarbe, auch pro Gerät */
export function firmenfarbe() {
  try { return farbeGueltig(localStorage.getItem(FARBE)) } catch { return farbeGueltig() }
}
export function setFirmenfarbe(f) {
  try { localStorage.setItem(FARBE, farbeGueltig(f)) } catch { /* egal */ }
  themeAnwenden()
}
let eigene = []   // gerade gesetzte Farben, damit beim Wechsel nichts übrig bleibt
function firmaFaerben(root, an, dunkel) {
  for (const k of eigene) root.style.removeProperty(k)
  const t = an ? Object.entries(firmenToene(firmenfarbe())[dunkel ? 'dark' : 'light']) : []
  eigene = t.map(([k, v]) => { root.style.setProperty('--' + k, v); return '--' + k })
}
export const nurDunkel = () => !!skinVon(skinWahl()).nurDunkel

const dunkelSystem = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches
export const istDunkel = (w = themeWahl()) => nurDunkel() || w === 'dunkel' || (w === 'auto' && dunkelSystem())

export function themeAnwenden(w = themeWahl()) {
  w = normalisiereTheme(w)
  const root = document.documentElement
  const dunkel = istDunkel(w), skin = skinVon(skinWahl())
  root.setAttribute('data-theme', dunkel ? 'dark' : 'light')
  if (skin.key === 'orange') root.removeAttribute('data-skin')
  else root.setAttribute('data-skin', skin.key)
  firmaFaerben(root, skin.key === 'firma', dunkel)
  root.style.colorScheme = dunkel ? 'dark' : 'light'
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', dunkel && !skin.nurDunkel ? '#0f1216' : skin.grund)
  hoerer.forEach((f) => f(w))
}

export function setTheme(w) {
  w = normalisiereTheme(w)
  try { localStorage.setItem(KEY, w) } catch { /* egal */ }
  themeAnwenden(w)
}

export function setSkin(key) {
  try { localStorage.setItem(SKIN, skinVon(key).key) } catch { /* egal */ }
  themeAnwenden()
}

export function aufTheme(f) { hoerer.add(f); return () => hoerer.delete(f) }

if (typeof window !== 'undefined') {
  themeAnwenden()
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => themeWahl() === 'auto' && themeAnwenden('auto')) } catch { /* alt */ }
}
