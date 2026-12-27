export function normalisiereTheme(value) {
  return ['auto','hell','dunkel'].includes(value) ? value : 'auto'
}
export function navAktiv(path, target, search = '') {
  // „Angebote“ ist die Vorgangsliste mit Auswahl, sonst wären dort zwei Punkte zugleich aktiv
  const angebote = path === '/vorgaenge' && /[?&]art=angebote(&|$)/.test(search)
  if (target === '/vorgaenge?art=angebote') return angebote
  if (target === '/vorgaenge') return path === target && !angebote
  return target === '/' ? path === '/' : path === target || path.startsWith(target + '/')
}
export function navFiltern(groups, query) {
  const terms = String(query ?? '').trim().toLocaleLowerCase('de-DE').split(/\s+/).filter(Boolean)
  return groups.map(g => ({...g, links: g.links.filter(([, , label, auch = '']) => terms.every(t => `${g.gruppe || 'Täglich'} ${label} ${auch}`.toLocaleLowerCase('de-DE').includes(t)))})).filter(g => g.links.length)
}
