const STUFEN = ['Angenommen', 'In Bearbeitung', 'Abholbereit']
export function portalStatus(status) {
  const index = ['angenommen', 'in_arbeit', 'fertig'].indexOf(status)
  return { bekannt: index >= 0, stufen: STUFEN.map((text, i) => ({ text, erreicht: index >= i, aktuell: index === i })) }
}
export function portalAbholung(value, status) {
  if (!value || !['angenommen', 'in_arbeit'].includes(status)) return null
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return null
  return date.toLocaleString('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' })
}
