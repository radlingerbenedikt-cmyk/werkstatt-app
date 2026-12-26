export function normalisiereTheme(value) {
  return ['auto','hell','dunkel'].includes(value) ? value : 'auto'
}
export function navAktiv(path, target) {
  // Angebote, Aufträge und Rechnungen liegen unter „Vorgänge“
  if (target === '/vorgaenge' && /^\/(auftraege|rechnungen)(\/|$)/.test(path)) return true
  return target === '/' ? path === '/' : path === target || path.startsWith(target + '/')
}
export function navFiltern(groups, query) {
  const terms = String(query ?? '').trim().toLocaleLowerCase('de-DE').split(/\s+/).filter(Boolean)
  return groups.map(g => ({...g, links: g.links.filter(([, , label, auch = '']) => terms.every(t => `${g.gruppe || 'Täglich'} ${label} ${auch}`.toLocaleLowerCase('de-DE').includes(t)))})).filter(g => g.links.length)
}
