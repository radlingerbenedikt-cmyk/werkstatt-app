import { nurWenn } from './lib/nurwenn'
import { supabase, q } from './supabase'
import { Btn, Kennzeichen, useAction } from './ui'
import BuehnenBrett from './BuehnenBrett'
import ZugSchild from './ZugSchild'
import AutoOben from './AutoOben'
import { useState } from 'react'
import { hallenplan, jeAuto } from './lib/hallenplan'
import { useZiehen } from './lib/ziehen'

const kzVon = (a) => a.fahrzeug?.kennzeichen || a.auftragsnr

/** Bühnenplan zum Ziehen für Halle und Leitstand: Welches Auto steht wo, welches ohne Bühne auf dem Hof? */
export default function HofPlan({ buehnen, auftraege, onChange, onOeffnen, hinweis }) {
  const [run] = useAction()
  const [bild, setBild] = useState(() => { try { return localStorage.getItem('werkstatt-halle-bild') !== '0' } catch { return true } })
  const zeigen = (x) => { setBild(x); try { localStorage.setItem('werkstatt-halle-bild', x ? '1' : '0') } catch { /* Speicher gesperrt */ } }
  const plan = hallenplan(buehnen, auftraege)
  const aufHof = jeAuto(auftraege.filter((a) => a.status === 'in_arbeit' || (a.status === 'angenommen' && (a.unterschrieben_am || a.da_seit))).sort((x, y) => !!y.buehne_id - !!x.buehne_id))
  const ohneBuehne = aufHof.filter((a) => !plan.plaetze.some((p) => p.id === a.buehne_id))
  const konflikt = plan.plaetze.filter((p) => p.status === 'konflikt')
  const stellen = (a, von, b, text) => run(() => q(nurWenn(supabase.from('auftrag').update({ buehne_id: b }).eq('id', a.id), { buehne_id: von })).finally(onChange), text)
  const [zug, ziehen] = useZiehen((id, z) => {
    const a = auftraege.find((x) => x.id === id), b = z.id === 'ohne' ? null : z.id.slice(7)
    if (!a || (a.buehne_id || null) === b) return
    stellen(a, a.buehne_id, b, { text: `${kzVon(a)} → ${b ? plan.plaetze.find((p) => p.id === b)?.name : 'ohne Bühne'}`, zurueck: () => stellen(a, b, a.buehne_id || null, `${kzVon(a)}: wieder wie vorher`) })
  })
  return (
    <section className="hallenplan">
      <div className="zeile-zwischen"><h3>Bühnenplan</h3><div className="actions"><div className="reiter klein" role="group" aria-label="Ansicht">{[[true, 'Bild'], [false, 'Liste']].map(([k, n]) => <button key={n} type="button" aria-pressed={bild === k} className={bild === k ? 'an' : ''} onClick={() => zeigen(k)}>{n}</button>)}</div><Btn onClick={onChange}>Aktualisieren</Btn></div></div>
      <p className="muted">Auto auf eine Bühne ziehen: kurz halten, dann schieben. {hinweis}</p>
      {!buehnen && <p>Bühnen im Offline-Stand nicht verfügbar.</p>}
      <BuehnenBrett buehnen={plan.plaetze} auftraege={aufHof} zug={zug} ziehen={ziehen} onOeffnen={onOeffnen} bild={bild} />
      {konflikt.length > 0 && <p className="hinweis">Mehrere Autos in Arbeit auf derselben Bühne: {konflikt.map((p) => p.name).join(', ')}</p>}
      {buehnen && <div data-ziel="ohne" className={`halle-ohne ${bild ? 'als-bild' : ''} ${zug?.ziel?.id === 'ohne' ? 'ueber' : ''}`}>
        <b>Auf dem Hof ohne Bühne ({ohneBuehne.length})</b>
        <div>{ohneBuehne.map((a) => <button key={a.id} type="button" className={`buehnen-auto ziehbar ${zug?.id === a.id ? 'weg' : ''}`} onPointerDown={(e) => ziehen(e, a.id, kzVon(a))} onClick={() => onOeffnen(a)}>{bild && <AutoOben status={a.status} />}<Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} /><small>{a.status === 'in_arbeit' ? 'in Arbeit' : 'wartet'}</small></button>)}
          {!ohneBuehne.length && <small className="muted">keins</small>}</div>
      </div>}
      <ZugSchild zug={zug} />
    </section>
  )
}
