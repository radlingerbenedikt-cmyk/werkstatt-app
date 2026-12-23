import { zahlOder } from './zahl.js'
/** Startmenge beim Zuordnen: ein Stück je Ziehen, Reste unter 1 (z. B. 0,5 l) ganz */
export const startmenge = (rest) => Math.min(1, Number(rest))

/** Eingabe prüfen: „2“, „0,5“ … höchstens der Rest */
export function mengeLesen(eingabe, rest) {
  const s = zahlOder(eingabe ?? startmenge(rest), NaN)
  const n = /^\d{1,9}(\.\d{1,3})?$/.test(String(s)) ? s : NaN
  if (!(n > 0) || n > Number(rest)) throw new Error(`Menge zwischen 0 und ${mengeText(rest)} angeben`)
  return n
}
export const mengeText = (n) => String(Math.round(Number(n) * 1000) / 1000).replace('.', ',')

/** Nächster Wert für − und + */
export function mengeSchritt(eingabe, rest, delta) {
  let n
  try { n = mengeLesen(eingabe, rest) } catch { n = startmenge(rest) }
  return mengeText(Math.max(startmenge(rest), Math.min(Number(rest), Math.round((n + delta) * 1000) / 1000)))
}
