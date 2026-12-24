import { normalisiereTheme } from './design.js'
import { SKINS, skinVon } from './skins.js'
import { farbeGueltig, firmenToene } from './firmenfarbe.js'
import { altGueltig, altToene } from './rohrfarbe.js'
/**
 * Darstellung: 'auto' (wie das Gerät), 'hell' oder 'dunkel'.
 * Wird pro Gerät gespeichert und vor dem ersten Zeichnen gesetzt (kein Aufblitzen).
 */
const KEY = 'werkstatt-theme'
const SKIN = 'werkstatt-skin'
const FARBE = 'werkstatt-firmenfarbe'
const ALT = 'werkstatt-altes-programm'
/** Seiten für Kunden (Portal, Freigabe, Online-Termin …): ohne eigene Wahl bleiben sie schlicht. Dieselbe Regel steht in index.html */
const KUNDENSEITE = /^#\/(freigabe|portal|termin|impressum|widerruf|datenschutz-hinweis)(\/|\?|$)/
const standardSkin = () => (typeof location !== 'undefined' && KUNDENSEITE.test(location.hash) ? 'nachtschicht' : SKINS[0].key)
const hoerer = new Set()

/** Ohne eigene Wahl: wie das Gerät. „Altes Programm“ beginnt dunkel, wie die alten Bildschirme */
export function themeWahl() {
  try { const w = localStorage.getItem(KEY); return w === null && skinWahl() === 'terminal' ? 'dunkel' : normalisiereTheme(w) } catch { return 'auto' }
}

/** Gewählter Skin (Aussehen), auch pro Gerät */
export function skinWahl() {
  try { return skinVon(localStorage.getItem(SKIN) || standardSkin()).key } catch { return standardSkin() }
}
/** Eigene Firmenfarbe, auch pro Gerät */
export function firmenfarbe() {
  try { return farbeGueltig(localStorage.getItem(FARBE)) } catch { return farbeGueltig() }
}
export function setFirmenfarbe(f) {
  try { localStorage.setItem(FARBE, farbeGueltig(f)) } catch { /* egal */ }
  themeAnwenden()
}
/** Einstellungen zu „Altes Programm“: { farbe, bunt, gross, roehre }, pro Gerät */
export function altesProgramm() {
  try { return altGueltig(JSON.parse(localStorage.getItem(ALT))) } catch { return altGueltig() }
}
export function setAltesProgramm(neu) {
  try { localStorage.setItem(ALT, JSON.stringify(altGueltig({ ...altesProgramm(), ...neu }))) } catch { /* egal */ }
  themeAnwenden()
}
let eigene = []   // gerade gesetzte Farben, damit beim Wechsel nichts übrig bleibt
function faerben(root, toene, dunkel) {
  for (const k of eigene) root.style.removeProperty(k)
  const t = toene ? Object.entries(toene[dunkel ? 'dark' : 'light']) : []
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
  const alt = skin.key === 'terminal' ? altesProgramm() : null
  for (const k of ['bunt', 'gross', 'roehre']) root.toggleAttribute('data-' + k, !!alt?.[k])
  const toene = alt ? altToene(alt) : skin.key === 'firma' ? firmenToene(firmenfarbe()) : null
  faerben(root, toene, dunkel)
  root.style.colorScheme = dunkel ? 'dark' : 'light'
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', alt ? toene[dunkel ? 'dark' : 'light'].bg : dunkel && !skin.nurDunkel ? '#0f1216' : skin.grund)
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
  window.addEventListener('hashchange', () => { const s = document.documentElement.getAttribute('data-skin') || 'orange'; if (s !== skinWahl()) themeAnwenden() })
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => themeWahl() === 'auto' && themeAnwenden('auto')) } catch { /* alt */ }
}
