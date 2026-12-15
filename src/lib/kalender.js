import { ausLokal, isoDatum, lokalInput } from './format.js'
// Kalendertage in Berlin, nicht 24-Stunden-Intervalle.
export const tagStart = d => new Date(ausLokal(`${isoDatum(new Date(d))}T00:00`))
export function plusTage(d, n) {
  const x = new Date(`${isoDatum(new Date(d))}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return new Date(ausLokal(`${x.toISOString().slice(0, 10)}T00:00`))
}
export const wochentag = d => new Date(`${isoDatum(new Date(d))}T12:00:00Z`).getUTCDay()
export const minutenAmTag = d => { const [h,m] = lokalInput(d).slice(11).split(':').map(Number); return h*60+m }
export function zeitAmTag(d, min) {
  const x = new Date(`${isoDatum(new Date(d))}T00:00:00Z`)
  x.setUTCMinutes(min)
  return new Date(ausLokal(x.toISOString().slice(0,16)))
}
