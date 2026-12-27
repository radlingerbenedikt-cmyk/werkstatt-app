import { supabase, q } from './supabase'
import { Btn, Loading, useAction, useLoad } from './ui'
import { mitCache, versuche } from './lib/offline'
import './lib/offline-jobs'
import { positionsArt } from './lib/positionsart'
import { stempelLaden } from './useStempel'

/** Arbeiten eines Auftrags, auf die man stempeln kann: Arbeitszeit und Pakete, ohne die „inkl.“-Zeilen */
export const arbeitenLaden = (auftragId) => mitCache(`arbeiten-${auftragId}`, async () => ({ l: (await q(supabase.from('auftragsposition').select('id, pos, bezeichnung, einheit, einzelpreis_netto, artikel(kategorie)').eq('auftrag_id', auftragId).order('pos')))
  .filter((p) => ['zeit', 'paket'].includes(positionsArt(p)) && !/^inkl\. /i.test(p.bezeichnung || '')).map((p) => ({ id: p.id, name: p.bezeichnung })) })).then((x) => x.l)

/** arbeit null = ganzer Auftrag. Läuft die Uhr schon auf diesem Auftrag, beginnt ein neuer Abschnitt */
export const stempelStart = (a, arbeit, zeit = new Date().toISOString()) => versuche('zeit_start', { auftrag_id: a.id, zeit, position_id: arbeit?.id || null, arbeit: true }, `${a.fahrzeug?.kennzeichen || a.auftragsnr}: Uhr gestartet`)
export const arbeitZuordnen = (z, id) => q(supabase.from('auftrag_zeit').update({ position_id: id || null }).eq('id', z.id))

/**
 * Woran genau? Vorher antippen startet die Uhr darauf. Läuft sie schon ohne Zuordnung, gilt die Wahl für die ganze laufende Zeit;
 * ist schon etwas gewählt, beginnt mit der neuen Wahl ein neuer Abschnitt.
 */
export default function ArbeitWahl({ auftrag, laeuft, onChange, beginnen }) {
  const [run, busy] = useAction(), state = useLoad(() => arbeitenLaden(auftrag.id), [auftrag.id])
  const l = state.data || []
  const waehlen = (p) => run(async () => {
    let wartet = null   // ohne Netz vorgemerkt: Die Uhr muss trotzdem sichtbar laufen
    if (laeuft && p && !laeuft.position_id && laeuft.id !== 'lokal') await arbeitZuordnen(laeuft, p.id)
    else { const zeit = new Date().toISOString(), r = await stempelStart(auftrag, p, zeit); if (r.offline) wartet = { start: zeit, position_id: p?.id || null, arbeit: p?.name || null }; else await beginnen?.() }
    await stempelLaden(); onChange?.(wartet)
  }, laeuft && p && !laeuft.position_id ? `Zeit zählt für: ${p.name}` : 'Uhr läuft')
  const an = (id) => !!laeuft && (laeuft.position_id || null) === id
  return (
    <div className="arbeit-wahl" role="group" aria-label="Woran genau?">
      <Loading state={state} />
      {state.data && <>
        <small className="muted">{!l.length ? 'Im Auftrag stehen noch keine Arbeiten. Die Zeit zählt für den ganzen Auftrag.' : !laeuft ? 'Antippen startet die Uhr auf diese Arbeit.' : laeuft.position_id ? 'Antippen wechselt die Arbeit, die bisherige Zeit bleibt stehen.' : 'Antippen ordnet die laufende Zeit dieser Arbeit zu.'}</small>
        <div className="actions">
          {l.map((p) => <Btn key={p.id} aria-pressed={an(p.id)} className={an(p.id) ? 'an' : ''} disabled={busy || an(p.id)} onClick={() => waehlen(p)}>{an(p.id) ? '● ' : '▶ '}{p.name}</Btn>)}
          {(!laeuft || laeuft.position_id) && <Btn disabled={busy} onClick={() => waehlen(null)}>▶ Ganzer Auftrag</Btn>}
        </div></>}
    </div>
  )
}

/** Nachträglich: zu welcher Arbeit gehört diese Zeit? */
export function ArbeitFuer({ z, arbeiten, onChange }) {
  const [run, busy] = useAction()
  if (!arbeiten.length && !z.arbeit) return null
  const weg = z.arbeit && !z.position_id
  return <select className="arbeit-fuer" aria-label="Zeit zuordnen" disabled={busy} value={weg ? 'weg' : z.position_id || ''} onChange={(e) => { const id = e.target.value; run(async () => { await arbeitZuordnen(z, id); await stempelLaden(); onChange?.() }, 'Zugeordnet') }}>
    <option value="">Ganzer Auftrag</option>{weg && <option value="weg" disabled>{z.arbeit} (gelöscht)</option>}
    {z.position_id && !arbeiten.some((p) => p.id === z.position_id) && <option value={z.position_id}>{z.arbeit}</option>}
    {arbeiten.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
}
