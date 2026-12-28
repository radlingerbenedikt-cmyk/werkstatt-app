import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { Btn, Kennzeichen, Loading, useAction, useDialog, useLoad, useToast } from './ui'
import BuehnenBrett from './BuehnenBrett'
import { SPALTEN, aufteilen, hinweis, spalte, verschieben, wann } from './lib/autos'
import { useZiehen } from './lib/ziehen'
import ZugSchild from './ZugSchild'
import useStempel from './useStempel'
import { werIstDran } from './lib/stempel'
import { autorName } from './ChatThread'
import { useFirma } from './App'
import { pruefen as endkontrolle } from './lib/endkontrolle'

/** Alle Autos der Woche auf einen Blick, gebaut für etwa 15 Stück. Ziehen in eine andere Spalte ändert den Stand. */
export default function AuftragsTafel({ auftraege, onOeffnen, onGeaendert }) {
  const [run, busy] = useAction()
  const toast = useToast()
  const dialog = useDialog(), { firma } = useFirma()
  const { liste: stempel } = useStempel()
  const [mehr, setMehr] = useState(false)
  const buehnen = useLoad(() => q(supabase.from('hebebuehne').select('id, name').eq('aktiv', true).order('sort')).catch(() => []))
  const kz = (a) => a.fahrzeug?.kennzeichen || a.auftragsnr
  const { spalten, spaeter, ohneAuto } = aufteilen(auftraege)

  const speichern = async (id, von, upd) => {
    const l = await q(supabase.from('auftrag').update(upd).eq('id', id).eq('status', von).select('id'))
    onGeaendert()
    if (!l.length) throw new Error('Nicht geändert: Ein anderes Gerät war schneller. Hier steht jetzt der neue Stand.')
  }
  const setzen = (id, ziel) => run(async () => {
    const a = auftraege.find((x) => x.id === id), v = a && verschieben(a, ziel)
    if (!v) return
    if (v.fehler) throw new Error(v.fehler)
    const vorher = Object.fromEntries(Object.keys(v.upd).map((k) => [k, a[k] ?? null])), neu = { ...a, ...v.upd }
    const kontrolle = neu.status === 'fertig' && a.status !== 'fertig' ? await endkontrolle(dialog, firma, a) : undefined
    if (kontrolle === null) return
    await speichern(id, a.status, kontrolle ? { ...v.upd, endkontrolle: kontrolle } : v.upd)
    toast.ok({
      text: ziel === 'angebot' && spalte(neu) === 'hof' ? `${kz(a)}: Angebot vorgemerkt, das Auto bleibt auf dem Hof` : `${kz(a)}: ${SPALTEN[spalte(neu)]}${ziel === 'kommt' && !a.termin ? '. Bitte noch einen Termin eintragen' : ''}`,
      zurueck: () => run(() => speichern(id, neu.status, vorher), `${kz(a)}: wieder ${SPALTEN[spalte(a)]}`),
    })
    // Die Uhr läuft nie auf den Namen dessen los, der im Büro die Karte zieht. Angehalten wird sie wie am Auftrag.
    if (a.status === 'in_arbeit' && neu.status !== 'in_arbeit') await rpc('zeit_stopp', { p_auftrag: id }).catch(() => { throw new Error('Der Stand ist gespeichert, aber die Arbeitszeit-Uhr nicht. Bitte unter „Arbeitszeit“ prüfen.') })
  })
  /** Auto auf eine Bühne stellen: Was auf der Bühne steht, steht auch auf dem Hof */
  const aufBuehne = (id, b) => run(async () => {
    const a = auftraege.find((x) => x.id === id), name = buehnen.data.find((x) => x.id === b)?.name
    if (!a || (a.buehne_id === b && spalte(a) === 'hof')) return
    const upd = { buehne_id: b, ...(a.status === 'angenommen' && !a.da_seit ? { da_seit: new Date().toISOString() } : {}) }
    const vorher = Object.fromEntries(Object.keys(upd).map((k) => [k, a[k] ?? null]))
    await speichern(id, a.status, upd)
    toast.ok({ text: `${kz(a)} → ${name}`, zurueck: () => run(() => speichern(id, a.status, vorher), `${kz(a)}: wieder wie vorher`) })
  })
  const [zug, ziehen] = useZiehen((id, z) => (z.id.startsWith('buehne:') ? aufBuehne(id, z.id.slice(7)) : setzen(id, z.id)))
  const zeigen = (k) => document.getElementById(`autos-${k}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })

  const karte = (a) => {
    const h = hinweis(a), dran = werIstDran(stempel, a.id, autorName)
    return (
      <button key={a.id} type="button" className={`ticket-karte ziehbar ${zug?.id === a.id ? 'weg' : ''}`} disabled={busy} onClick={() => onOeffnen(a)} onPointerDown={(e) => ziehen(e, a.id, kz(a))}>
        <span className="ticket-kopf"><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} /><span>{wann(a)}</span></span>
        <b className="eine-zeile">{a.kunde?.anzeigename}</b>
        <small className="eine-zeile">{[[a.fahrzeug?.marke, a.fahrzeug?.modell].filter(Boolean).join(' '), a.kundenwunsch?.split('\n')[0]].filter(Boolean).join(' · ')}</small>
        {dran && <small className="dran"><i className="puls" aria-hidden="true" /> {dran}</small>}
        {h && !(dran && h.text === 'In Arbeit') && <small className={h.eilt ? 'spaet' : ''}>{h.text}</small>}
      </button>
    )
  }

  // Erst zeigen, wenn auch die Bühnen da sind: Sonst rutschen die Karten nach und man erwischt das falsche Auto
  if (!buehnen.data) return <Loading state={buehnen} />
  return (
    <div className="autos">
      <div className="ticket-reiter" role="group" aria-label="Spalte">
        {Object.entries(SPALTEN).map(([k, n]) => <button key={k} type="button" data-ziel={k} className={zug?.ziel?.id === k ? 'ueber' : ''} onClick={() => zeigen(k)}><b>{spalten[k].length}</b> {n}</button>)}
      </div>
      <BuehnenBrett buehnen={buehnen.data} auftraege={auftraege.filter((a) => spalte(a) === 'hof')} zug={zug} ziehen={ziehen} onOeffnen={onOeffnen} />
      <div className="ticket-tafel">
        {Object.entries(SPALTEN).map(([k, n]) => (
          <section key={k} id={`autos-${k}`} data-ziel={k} aria-label={n} className={`ticket-spalte ${zug?.ziel?.id === k ? 'ueber' : ''}`}>
            <h3>{n} <span className="muted">{spalten[k].length}</span></h3>
            {spalten[k].map(karte)}
            {!spalten[k].length && <p className="muted">Gerade keins</p>}
            {k === 'kommt' && mehr && spaeter.map(karte)}
            {k === 'kommt' && spaeter.length > 0 && <Btn className="small" aria-expanded={mehr} onClick={() => setMehr(!mehr)}>{mehr ? 'Spätere ausblenden' : `+ ${spaeter.length} später als 7 Tage`}</Btn>}
          </section>
        ))}
      </div>
      <p className="muted tafel-hinweis">Karte auf eine Bühne oder in eine andere Spalte ziehen. Mit dem Finger kurz halten, dann ziehen.<span className="nur-maus"> Tastatur: Leertaste hebt an, Pfeile verschieben, Enter legt ab.</span>
        {ohneAuto.length > 0 && <> {ohneAuto.length} {ohneAuto.length === 1 ? 'Auftrag' : 'Aufträge'} ohne Auto {ohneAuto.length === 1 ? 'steht' : 'stehen'} nur in der Auftragsliste.</>}</p>
      <ZugSchild zug={zug} />
    </div>
  )
}
