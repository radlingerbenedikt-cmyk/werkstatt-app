import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Icon from './Icon'
import { navAktiv } from './lib/design'
import { gruppeOffen, menueZuLesen, menueZuSchreiben } from './lib/menue'
import { zahlSumme, zahlText } from './lib/neues'
import { seiteGeoeffnet } from './lib/optik'

/** Die Markierung gleitet zum aktiven Punkt */
function MenuMarke() {
  const el = useRef(), { pathname } = useLocation()
  useLayoutEffect(() => { seiteGeoeffnet(pathname) }, [pathname])
  useLayoutEffect(() => {
    const a = el.current.parentElement.querySelector('a.active:not(.brand)'), m = el.current
    if (!a?.offsetHeight) return m.classList.remove('da')
    m.style.transform = `translateY(${a.offsetTop}px)`; m.style.height = `${a.offsetHeight}px`
    m.classList.add('da')
  })
  return <i ref={el} className="fx-marke" aria-hidden="true" />
}
export function NavZahl({ n, text = 'offen' }) {
  return n > 0 ? <span className="nav-zahl"><span aria-hidden="true">{zahlText(n)}</span><span className="nur-vorlesen">, {n} {text}</span></span> : null
}
export const zahlWort = (to) => (to === '/tickets' ? 'neu oder für dich' : 'offen')

/** Menüpunkte in der Seitenleiste. Untergruppen klappen auf und zu, je Gerät gemerkt. Die Gruppe der offenen Seite geht von selbst auf */
export default function SeitenMenue({ gruppen, neues }) {
  const { pathname, search } = useLocation(), aktiv = (l) => l[4].some(([to]) => navAktiv(pathname, to, search))
  const hier = gruppen.find((g) => g.links.some(aktiv))?.gruppe
  const [eigen, setEigen] = useState(menueZuLesen), [kurz, setKurz] = useState(null)   // kurz: nur wegen der offenen Seite aufgeklappt
  useEffect(() => { setKurz(hier || null) }, [hier, pathname, search])
  const auf = (g) => !g.gruppe || kurz === g.gruppe || gruppeOffen(g, eigen)
  const klappen = (g) => {
    const neu = { ...eigen, [g.gruppe]: !auf(g) }
    setKurz(null); setEigen(neu); menueZuSchreiben(neu)
  }
  return <>
    <MenuMarke />
    {gruppen.map((g, i) => {
      const offen = auf(g), id = `menue-${i}`
      return <div key={g.gruppe || 'start'} className="menue-gruppe">
        {g.gruppe && <button type="button" className={`gruppe ${!offen && g.gruppe === hier ? 'hier' : ''}`} aria-expanded={offen} aria-controls={id} onClick={() => klappen(g)}>
          <span>{g.gruppe}</span>{!offen && <NavZahl n={g.links.reduce((s, l) => s + zahlSumme(neues, l[4]), 0)} />}<i className="klapp-pfeil" aria-hidden="true" /></button>}
        <div id={id} hidden={!offen}>
          {offen && g.links.map((l) => { const [to, icon, text] = l, an = aktiv(l); return <Link key={to} to={to} className={an ? 'active' : ''} aria-current={an ? 'page' : undefined}><Icon name={icon} />{text}<NavZahl n={zahlSumme(neues, l[4])} text={zahlWort(to)} /></Link> })}
        </div>
      </div>
    })}
  </>
}
