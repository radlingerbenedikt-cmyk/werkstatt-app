const zwei = (n) => String(n).padStart(2, '0')
const ALLE = Array.from({ length: 96 }, (_, i) => `${zwei(Math.floor(i / 4))}:${zwei((i % 4) * 15)}`)
/** Uhrzeiten im Viertelstundentakt, zuerst der Arbeitstag. Ein krummer Bestandswert (10:07) bleibt wählbar und geht nie still verloren */
export function zeitWahl(wert) {
  const extra = /^\d{2}:\d{2}/.test(wert || '') && !ALLE.includes(wert.slice(0, 5)) ? [wert.slice(0, 5)] : []
  const l = [...ALLE, ...extra].sort(), tag = (t) => t >= '05:00' && t < '23:00'
  return { tag: l.filter(tag), nacht: [...l.filter((t) => t >= '23:00'), ...l.filter((t) => t < '05:00')] }
}
