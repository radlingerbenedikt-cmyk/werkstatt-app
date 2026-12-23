import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { Badge, Kennzeichen, useAction, useToast } from './ui'
import { datumZeit } from './lib/format'
import { AUFTRAG_STATUS } from './lib/daten'
import { useZiehen } from './lib/ziehen'
import ZugSchild from './ZugSchild'

const SPALTEN = ['angenommen', 'in_arbeit', 'fertig']

/** Offene Aufträge als Tafel: Karte in eine andere Spalte ziehen ändert den Status */
export default function AuftragsTafel({ auftraege, onOeffnen, onGeaendert }) {
  const [run, busy] = useAction()
  const toast = useToast()
  const [spalte, setSpalte] = useState('angenommen')   // am Handy eine Spalte auf einmal
  const kz = (a) => a.fahrzeug?.kennzeichen || a.auftragsnr

  const speichern = async (id, von, upd) => {
    const l = await q(supabase.from('auftrag').update(upd).eq('id', id).eq('status', von).select('id'))
    onGeaendert()
    if (!l.length) throw new Error('Nicht geändert: Ein anderes Gerät war schneller. Die Tafel zeigt jetzt den neuen Stand.')
  }
  const setzen = (id, status) => run(async () => {
    const a = auftraege.find((x) => x.id === id)
    if (!a || a.status === status) return
    const vorher = { status: a.status, fertig_am: a.fertig_am, benachrichtigt_am: a.benachrichtigt_am }
    // Zurück aus „Fertig“: Datum und „Kunde weiß Bescheid“ gelten dann nicht mehr
    await speichern(id, a.status, { status, ...(status === 'fertig' ? { fertig_am: a.fertig_am || new Date().toISOString() } : { fertig_am: null, benachrichtigt_am: null }) })
    toast.ok({ text: `${kz(a)}: ${AUFTRAG_STATUS[status].label}`, zurueck: () => run(() => speichern(id, status, vorher), `${kz(a)}: wieder ${AUFTRAG_STATUS[a.status].label}`) })
    // Die Uhr läuft nie auf den Namen dessen los, der im Büro die Karte zieht. Angehalten wird sie wie am Auftrag.
    if (status !== 'in_arbeit') await rpc('zeit_stopp', { p_auftrag: id }).catch(() => { throw new Error('Der Status ist gespeichert, aber die Arbeitszeit-Uhr nicht. Bitte unter „Arbeitszeit“ prüfen.') })
  })
  const [zug, ziehen] = useZiehen((id, z) => setzen(id, z.id))
  const liste = (s) => auftraege.filter((a) => a.status === s).sort((a, b) => (a.termin || '9').localeCompare(b.termin || '9'))

  return (
    <>
      <div className="ticket-reiter drei" role="group" aria-label="Spalte">
        {SPALTEN.map((s) => <button key={s} type="button" data-ziel={s} className={zug?.ziel?.id === s ? 'ueber' : ''} aria-pressed={spalte === s} onClick={() => setSpalte(s)}>{AUFTRAG_STATUS[s].label} <b>{liste(s).length}</b></button>)}
      </div>
      <p className="muted tafel-hinweis">Karte in eine andere Spalte ziehen, um den Status zu ändern. Mit dem Finger kurz halten, dann ziehen.</p>
      <div className="ticket-tafel drei">
        {SPALTEN.map((s) => (
          <section key={s} data-ziel={s} aria-label={AUFTRAG_STATUS[s].label} className={`ticket-spalte ${spalte === s ? 'aktiv' : ''} ${zug?.ziel?.id === s ? 'ueber' : ''}`}>
            <h2><Badge color={AUFTRAG_STATUS[s].color}>{AUFTRAG_STATUS[s].label}</Badge> <span className="muted">{liste(s).length}</span></h2>
            {liste(s).map((a) => (
              <button key={a.id} type="button" className={`ticket-karte ziehbar ${zug?.id === a.id ? 'weg' : ''}`} disabled={busy} onClick={() => onOeffnen(a)} onPointerDown={(e) => ziehen(e, a.id, kz(a))}>
                <span className="ticket-kopf"><Kennzeichen kz={a.fahrzeug?.kennzeichen} ersatz={a.auftragsnr} />{a.termin && <span>{datumZeit(a.termin)}</span>}</span>
                <b>{a.kunde?.anzeigename}</b>
                <small>{[[a.fahrzeug?.marke, a.fahrzeug?.modell].filter(Boolean).join(' '), a.kundenwunsch?.slice(0, 60)].filter(Boolean).join(' · ')}</small>
              </button>
            ))}
            {!liste(s).length && <p className="muted">Gerade nichts</p>}
          </section>
        ))}
      </div>
      <ZugSchild zug={zug} />
    </>
  )
}
