import { SCHRITTE } from './lib/ablauf'

/** Wo steht der Auftrag, und was kommt als Nächstes? */
export default function AblaufLeiste({ weg, children }) {
  if (!weg) return null
  return (
    <section className="ablauf" aria-label="Stand des Auftrags">
      <ol>
        {SCHRITTE.map((s, i) => <li key={s} className={i < weg.stand ? 'erledigt' : i === weg.stand ? 'jetzt' : ''} aria-current={i === weg.stand ? 'step' : undefined}>
          {s}{i < weg.stand && <span className="nur-vorlesen"> erledigt</span>}</li>)}
      </ol>
      <p>{weg.text} {children}</p>
    </section>
  )
}
