import { Suspense, lazy, useState } from 'react'
import { anwenden, merkbar, versetzen } from './lib/ordnung'
import { useZiehen } from './lib/ziehen'
import { ordnungSetzen, useOrdnungStand } from './ordnungStand'

const Kopf = lazy(() => import('./OrdnenWerkzeug').then((m) => ({ default: m.Kopf })))
const Leiste = lazy(() => import('./OrdnenWerkzeug').then((m) => ({ default: m.Leiste })))
const Fenster = lazy(() => import('./OrdnenWerkzeug').then((m) => ({ default: m.ListeFenster })))

/** Eine Seite, eine Tabelle oder ein Reiter in eigener Reihenfolge. standard: [{ id, name, g, fest }] */
export function useOrdnung(seite, standard) {
  const eigen = useOrdnungStand().seiten[seite], [um, setUm] = useState(false)
  const liste = anwenden(standard, eigen)
  return { seite, liste, eigen: !!eigen?.length, um, setUm,
    setzen: (l) => ordnungSetzen((s) => ({ ...s, seiten: { ...s.seiten, [seite]: merkbar(l) } })),
    zurueck: () => ordnungSetzen((s) => ({ ...s, seiten: Object.fromEntries(Object.entries(s.seiten).filter(([k]) => k !== seite)) })) }
}

export const OrdnenKnopf = ({ o, children = 'Seite umbauen' }) => (o.um ? null : <button type="button" className="btn" onClick={() => o.setUm(true)}>{children}</button>)

/** Blöcke einer Seite. teile: [{ id, el, klasse, anker }]. Beim Umbauen bleibt der Inhalt an seinem Platz eingehängt, Angefangenes geht nicht verloren */
export function Ordnen({ o, teile, className = '', ...rest }) {
  const da = new Map(teile.map((t) => [t.id, t])), name = (id) => o.liste.find((x) => x.id === id)?.name
  const [zug, ziehen] = useZiehen((id, ziel) => o.setzen(versetzen(o.liste, id, ziel.id, ziel.nach)))
  return <>
    {o.um && <Suspense fallback={null}><Leiste o={o} zug={zug} /></Suspense>}
    <div className={`ordnen-raster ${o.eigen ? 'eigen' : ''} ${o.um ? 'umbau-raster' : ''} ${className}`} data-ziel-bereich={o.um ? '' : undefined} {...rest}>
      {o.liste.filter((x) => !x.weg && (da.get(x.id)?.el || o.um)).map((x) => (
        <section key={x.id} id={da.get(x.id)?.anker} aria-label={o.um ? x.name : undefined} data-block={x.id} data-ziel={o.um ? x.id : da.get(x.id)?.ziel}
          className={`o${x.g || 12} ${da.get(x.id)?.klasse || ''} ${o.um && zug?.id === x.id ? 'weg' : ''} ${zug?.ziel?.id === x.id && zug.id !== x.id ? (zug.ziel.nach ? 'einf-nach' : 'einf-vor') : ''}`}>
          {o.um && <Suspense fallback={null}><Kopf o={o} x={x} ziehen={(e) => ziehen(e, x.id, name(x.id))} /></Suspense>}
          <div className={`ordnen-inhalt ${o.um ? 'umbau-inhalt' : ''}`} inert={o.um ? '' : undefined}>{da.get(x.id)?.el || (o.um && <p className="muted">Erscheint, sobald es hier etwas gibt.</p>)}</div>
        </section>
      ))}
    </div>
  </>
}

/** Fenster zum Ordnen von Spalten oder Reitern */
export const OrdnenFenster = ({ o, titel, text }) => (o.um ? <Suspense fallback={null}><Fenster o={o} titel={titel} text={text} /></Suspense> : null)
