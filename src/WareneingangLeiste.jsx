import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { Btn, Loading, MehrZeigen, useAction, useLoad } from './ui'
import { useLive } from './Fenster'
import ZugSchild from './ZugSchild'
import Icon from './Icon'
import { useZiehen } from './lib/ziehen'
import { datum, eur } from './lib/format'
import { passt } from './lib/suchtext'
import { mengeLesen, mengeSchritt, mengeText, startmenge } from './lib/teilemenge'

/** Gelieferte Teile ohne Auftrag, rechts neben dem Auftrag. In die Positionen ziehen oder „+“ tippen */
export default function WareneingangLeiste({ auftrag, onChange, onClose }) {
  const [run, busy] = useAction(), [suche, setSuche] = useState(''), [mengen, setMengen] = useState({}), [zeigen, setZeigen] = useState(25), [letzte, setLetzte] = useState(null)
  const state = useLoad(() => rpc('teile_offen').then((l) => l || []), [])
  useLive(() => state.reload())
  const meins = (t) => t.passender_auftrag === auftrag.id
  const teile = (state.data || []).filter((t) => passt(suche, [t.bezeichnung, t.artikelnr, t.lieferant, t.beleg_nr, t.fin])).sort((a, b) => meins(b) - meins(a))
  const menge = (t) => mengen[t.position_id] ?? mengeText(startmenge(t.rest))
  const nehmen = (t, feste) => run(async () => {
    const m = feste ?? mengeLesen(mengen[t.position_id], t.rest)
    const id = await rpc('wareneingang_zuordnen', { p_position: t.position_id, p_auftrag: auftrag.id, p_menge: m })
    setLetzte({ id, menge: m, name: t.bezeichnung }); setMengen(({ [t.position_id]: _, ...r }) => r)   // eslint-disable-line no-unused-vars
    state.reload(); onChange()
  }, `${t.bezeichnung} ist im Auftrag`)
  const zurueck = () => run(async () => { await rpc('zuordnung_verringern', { p_auftragsposition: letzte.id, p_menge: letzte.menge }); setLetzte(null); state.reload(); onChange() }, 'Zurückgenommen')
  const lager = (t) => run(async () => { await q(supabase.from('wareneingang_position').update({ fuer_lager: true }).eq('id', t.position_id)); state.reload() }, 'Als Lagerware markiert')
  const [zug, ziehen] = useZiehen((id, z) => { const t = state.data?.find((x) => x.position_id === id); if (t && z.el.closest('#positionen')) nehmen(t) })
  return (
    <aside className="we-leiste" aria-label="Wareneingang">
      <div className="we-leiste-kopf"><h3><Icon name="paket" /> Wareneingang</h3><button type="button" className="btn small" aria-label="Wareneingang ausblenden" onClick={onClose}>✕</button></div>
      <p className="muted">{zug ? 'Bei den Positionen loslassen.' : <><span className="we-ziehen">In die Positionen ziehen oder </span>„+ In den Auftrag“ antippen.</>}</p>
      {(state.data?.length > 6 || suche) && <input type="search" aria-label="Geliefertes Teil suchen" placeholder="Teil, Nummer, Lieferant" value={suche} onChange={(e) => setSuche(e.target.value)} />}
      {letzte && <p role="status">{mengeText(letzte.menge)} × {letzte.name} ist drin. <button type="button" className="link" disabled={busy} onClick={zurueck}>Rückgängig</button></p>}
      <Loading state={state} />
      {state.data && !teile.length && <p className="muted">{suche ? 'Nichts gefunden.' : 'Alle gelieferten Teile sind zugeordnet.'}</p>}
      <ul>{teile.slice(0, zeigen).map((t) => (
        <li key={t.position_id} className={`${meins(t) ? 'passt' : ''} ${zug?.id === t.position_id ? 'weg' : ''}`} onPointerDown={(e) => !busy && ziehen(e, t.position_id, `${menge(t)} × ${t.bezeichnung}`)}>
          <span className="we-griff"><Icon name="griff" size={18} /></span>
          <div><b>{t.bezeichnung}</b>{meins(t) && <small className="gruen">für dieses Auto</small>}
            <small className="muted">{mengeText(t.rest)} da · {eur(t.ek_netto)} · {t.lieferant || 'Lieferant unbekannt'} · {datum(t.datum)}</small>
            <div className="we-knoepfe">
              {Number(t.rest) > 1 && <><Btn className="small" aria-label={`${t.bezeichnung}: weniger`} onClick={() => setMengen((m) => ({ ...m, [t.position_id]: mengeSchritt(m[t.position_id], t.rest, -1) }))}>−</Btn>
                <input aria-label={`${t.bezeichnung}: Menge`} inputMode="decimal" value={menge(t)} onChange={(e) => { const v = e.target.value; setMengen((m) => ({ ...m, [t.position_id]: v })) }} />
                <Btn className="small" aria-label={`${t.bezeichnung}: mehr`} onClick={() => setMengen((m) => ({ ...m, [t.position_id]: mengeSchritt(m[t.position_id], t.rest, 1) }))}>+</Btn></>}
              <Btn className="small" variant={meins(t) ? 'primary' : undefined} disabled={busy} aria-label={`${t.bezeichnung} in den Auftrag`} onClick={() => nehmen(t)}>+ In den Auftrag</Btn>
              <button type="button" className="link" disabled={busy} onClick={() => lager(t)}>Lagerware</button>
            </div></div>
        </li>))}</ul>
      <MehrZeigen anzahl={teile.length} zeigen={zeigen} setZeigen={setZeigen} schritt={25} />
      <ZugSchild zug={zug} />
    </aside>
  )
}
