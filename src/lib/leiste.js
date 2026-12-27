/** Seitenleiste am PC: 'voll', 'schmal' (nur Symbole) oder 'weg'. Je Gerät gemerkt */
const KEY = 'werkstatt-seitenleiste'
export const LEISTEN = ['voll', 'schmal', 'weg']
export function leisteLesen() { try { const w = localStorage.getItem(KEY); return LEISTEN.includes(w) ? w : 'voll' } catch { return 'voll' } }
export function leisteMerken(w) { try { localStorage.setItem(KEY, w) } catch { /* gilt dann nur bis zum Neuladen */ } }
