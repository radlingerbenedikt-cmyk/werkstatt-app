import { normalisiereTheme } from './design.js'
/**
 * Darstellung: 'auto' (wie das Gerät), 'hell' oder 'dunkel'.
 * Wird pro Gerät gespeichert und vor dem ersten Zeichnen gesetzt (kein Aufblitzen).
 */
const KEY = 'werkstatt-theme'
const hoerer = new Set()

export function themeWahl() {
  try { return normalisiereTheme(localStorage.getItem(KEY)) } catch { return 'auto' }
}

const dunkelSystem = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches
export const istDunkel = (w = themeWahl()) => w === 'dunkel' || (w === 'auto' && dunkelSystem())

export function themeAnwenden(w = themeWahl()) {
  w = normalisiereTheme(w)
  const root = document.documentElement
  if (w === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', w === 'dunkel' ? 'dark' : 'light')
  root.style.colorScheme = istDunkel(w) ? 'dark' : 'light'
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', istDunkel(w) ? '#0f1216' : '#f4f5f7')
  hoerer.forEach((f) => f(w))
}

export function setTheme(w) {
  w = normalisiereTheme(w)
  try { localStorage.setItem(KEY, w) } catch { /* egal */ }
  themeAnwenden(w)
}

export function aufTheme(f) { hoerer.add(f); return () => hoerer.delete(f) }

if (typeof window !== 'undefined') {
  themeAnwenden()
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => themeWahl() === 'auto' && themeAnwenden('auto')) } catch { /* alt */ }
}
