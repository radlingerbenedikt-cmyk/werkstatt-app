import { Link, useLocation } from 'react-router-dom'
import { darf } from './lib/rechte'

/** Angebote, Aufträge und Rechnungen unter einem Dach: dieselbe Reiterleiste auf allen vier Seiten */
export default function VorgangsReiter() {
  const { pathname, search } = useLocation(), angebote = pathname === '/vorgaenge' && /art=angebote/.test(search)
  const hier = (z) => (z === '/vorgaenge' ? pathname === z && !angebote : z.includes('?') ? angebote : pathname === z)
  return <nav className="vorgangs-reiter" aria-label="Vorgänge">
    {[['/vorgaenge', 'Alle'], ['/vorgaenge?art=angebote', 'Angebote'], ['/auftraege', 'Aufträge'], ...(darf('rechnungen') ? [['/rechnungen', 'Rechnungen']] : [])]
      .map(([z, n]) => <Link key={z} to={z} aria-current={hier(z) ? 'page' : undefined} className={hier(z) ? 'hier' : ''}>{n}</Link>)}
  </nav>
}
