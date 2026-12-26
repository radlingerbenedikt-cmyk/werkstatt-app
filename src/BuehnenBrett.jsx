import { Kennzeichen } from './ui'
import AutoOben from './AutoOben'
import { useTeam } from './Team'
import { amPlatz } from './lib/team'

/** Kleiner Bühnenplan: Welches Auto steht wo? Jede Bühne ist ein Ziel zum Ziehen (data-ziel="buehne:…"). */
export default function BuehnenBrett({ buehnen, auftraege, zug, ziehen, onOeffnen, bild }) {
  const team = useTeam()
  if (!buehnen?.length) return null
  return (
    <div className={`buehnen-brett ${bild ? 'als-bild' : ''}`} role="group" aria-label="Bühnen">
      {buehnen.map((b) => {
        const l = auftraege.filter((a) => a.buehne_id === b.id), ziel = `buehne:${b.id}`, dazu = [b.typ && !b.name.toLowerCase().startsWith(b.typ.toLowerCase()) && b.typ !== 'Hebebühne' && b.typ, b.hinweis, amPlatz(b.id, team)].filter(Boolean).join(', ')
        return (
          <section key={b.id} data-ziel={ziel} aria-label={b.name} className={`${zug?.ziel?.id === ziel ? 'ueber' : ''} ${l.length ? 'belegt' : ''}`}>
            <b>{b.name}</b>{dazu && <small className="platz-dazu">{dazu}</small>}
            {l.map((a) => (
              <button key={a.id} type="button" className={`buehnen-auto ziehbar ${zug?.id === a.id ? 'weg' : ''}`} onPointerDown={(e) => ziehen(e, a.id, a.fahrzeug?.kennzeichen || a.auftragsnr)} onClick={() => onOeffnen(a)}>
                {bild && <AutoOben status={a.status} />}<Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} /><small>{a.status === 'in_arbeit' ? 'in Arbeit' : a.status === 'fertig' ? 'fertig' : 'wartet'}</small>
              </button>
            ))}
            {!l.length && <small className="muted">frei</small>}
          </section>
        )
      })}
    </div>
  )
}
