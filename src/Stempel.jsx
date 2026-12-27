import { supabase, q } from './supabase'
import { Btn, Card, Kennzeichen, useAction, useDialog } from './ui'
import { autorName } from './ChatThread'
import { dauer } from './ZeitUhr'
import { versuche } from './lib/offline'
import './lib/offline-jobs'
import { ausLokal, datum, isoDatum, lokalInput, uhr } from './lib/format'
import { feierabend, jePerson, laufende, minuten, vergessen } from './lib/stempel'
import useStempel, { stempelLaden } from './useStempel'

const seit = (z) => (isoDatum(new Date(z.start)) === isoDatum() ? `${uhr(z.start)} Uhr` : `${datum(isoDatum(new Date(z.start)))}, ${uhr(z.start)} Uhr`)
const kz = (a) => a?.fahrzeug?.kennzeichen || a?.auftragsnr || 'Auftrag'

/** Ausstempeln: sich selbst oder als Chef jemand anderen. Vergessene Stempel fragen nach dem Feierabend. */
export function useAusstempeln() {
  const [run, busy] = useAction()
  const dialog = useDialog()
  const aus = (z, a) => run(async () => {
    let zeit = new Date().toISOString()
    if (vergessen(z, Date.now())) {
      const e = await dialog.prompt(`Eingestempelt seit ${seit(z)}. Wann war an diesem Tag Schluss?`, { label: 'Uhrzeit, z. B. 17:30', title: 'Ausstempeln vergessen?' })
      if (!e) return false
      zeit = feierabend(z, e, { ausLokal, lokalInput })
    }
    if (z.eigen) await versuche('zeit_stopp', { auftrag_id: z.auftrag_id, zeit }, `${kz(a)}: Uhr gestoppt`)
    else await q(supabase.from('auftrag_zeit').update({ ende: zeit }).eq('id', z.id).is('ende', null))
    await stempelLaden()
  }, z.eigen ? 'Ausgestempelt' : `${autorName(z.person)} ausgestempelt`)
  return [aus, busy]
}

/** Auf jeder Seite sichtbar, solange die eigene Uhr läuft */
export function StempelLeiste() {
  const { liste, auftraege, jetzt } = useStempel()
  const [aus, busy] = useAusstempeln()
  return laufende(liste).filter((z) => z.eigen).map((z) => {
    const a = auftraege[z.auftrag_id], alt = vergessen(z, jetzt)
    return (
      <section key={z.id} className={`stempel-leiste ${alt ? 'alt' : ''}`} aria-label="Du bist eingestempelt">
        <i className="puls" aria-hidden="true" />
        <span>{alt ? 'Ausstempeln vergessen?' : 'Eingestempelt:'} <a href={`#/auftraege/${z.auftrag_id}`}>{kz(a)}</a>{z.arbeit && ` · ${z.arbeit}`} <span className="mono">{dauer(minuten(z, jetzt))}</span></span>
        <Btn className="small" onClick={() => aus(z, a)} disabled={busy}>■ Ausstempeln</Btn>
      </section>
    )
  })
}

/** Für den Chef: Wer arbeitet gerade an welchem Auto? auftraege = offene Aufträge, um stehende Autos zu nennen */
export function WerArbeitet({ auftraege = [], actions, alle }) {
  const s = useStempel()
  const [aus, busy] = useAusstempeln()
  const personen = jePerson(s.liste, s.jetzt), aktiv = personen.filter((p) => p.laeuft)
  const dran = new Set(laufende(s.liste).map((z) => z.auftrag_id))
  const steht = auftraege.filter((a) => a.status === 'in_arbeit' && a.fahrzeug_id && !dran.has(a.id))
  return (
    <Card title={`Wer arbeitet gerade (${aktiv.length})`} actions={actions}>
      <ul className="stempel-liste">
        {(alle ? personen : aktiv).map((p) => {
          const z = p.laeuft, a = z && s.auftraege[z.auftrag_id]
          return (
            <li key={p.person} className={z ? '' : 'pause'}>
              <i className={z ? 'puls' : 'puls aus'} aria-hidden="true" />
              <span className="wer"><b>{p.eigen ? 'Du' : autorName(p.person)}</b><small>heute {dauer(p.minuten)}</small></span>
              {z ? <a className="woran" href={`#/auftraege/${z.auftrag_id}`}><Kennzeichen kz={a?.fahrzeug?.kennzeichen} ersatz={a?.auftragsnr} /><small>{z.arbeit || [a?.fahrzeug?.marke, a?.fahrzeug?.modell].filter(Boolean).join(' ') || a?.kunde?.anzeigename}</small></a> : <span className="woran muted">gerade nicht eingestempelt</span>}
              {z && <span className={`seit ${vergessen(z, s.jetzt) ? 'spaet' : ''}`}><b className="mono">{dauer(minuten(z, s.jetzt))}</b><small>{vergessen(z, s.jetzt) ? 'vergessen? ' : ''}seit {seit(z)}</small></span>}
              {z && alle && <Btn className="small" onClick={() => aus(z, a)} disabled={busy} aria-label={`${p.eigen ? 'Dich' : autorName(p.person)} ausstempeln`}>Ausstempeln</Btn>}
            </li>
          )
        })}
      </ul>
      {s.geladen && !(alle ? personen : aktiv).length && <p className="muted">Gerade ist niemand eingestempelt.</p>}
      {steht.length > 0 && <p className="muted stempel-steht">In Arbeit, aber gerade niemand dran: {steht.map((a, i) => <span key={a.id}>{i > 0 && ', '}<a href={`#/auftraege/${a.id}`}>{kz(a)}</a></span>)}</p>}
    </Card>
  )
}
