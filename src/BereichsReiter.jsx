import { useLayoutEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { navAktiv } from './lib/design'
import { reiterFuer } from './lib/menue'
import { zahlFuer } from './lib/neues'
import { useOrdnungStand } from './ordnungStand'
import { useRechte } from './Rechte'
import { NavZahl, zahlWort } from './SeitenMenue'

/** Verwandte Seiten unter einem Dach: dieselbe Reiterleiste auf jeder von ihnen */
export default function BereichsReiter({ neues }) {
  const { pathname, search } = useLocation(), el = useRef(), [name, seiten] = reiterFuer(useRechte(), useOrdnungStand(), pathname) || []
  // Am Handy ist die Leiste breiter als der Bildschirm: der offene Reiter muss zu sehen sein
  useLayoutEffect(() => { const l = el.current, a = l?.querySelector('.hier'); if (a) l.scrollLeft = a.offsetLeft - (l.clientWidth - a.offsetWidth) / 2 }, [pathname, search, name])
  if (!seiten) return null
  return <nav ref={el} className="vorgangs-reiter" aria-label={name}>
    {seiten.map(([to, n]) => { const hier = navAktiv(pathname, to, search); return <Link key={to} to={to} aria-current={hier ? 'page' : undefined} className={hier ? 'hier' : ''}>{n}<NavZahl n={zahlFuer(neues, to)} text={zahlWort(to)} /></Link> })}
  </nav>
}
