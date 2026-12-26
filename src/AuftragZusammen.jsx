import { supabase, q, rpc } from './supabase'
import { Btn, useAction, useDialog, useLoad } from './ui'
import { datum } from './lib/format'

/** Steht zum selben Auto noch ein offener Auftrag da, lässt er sich hierher holen (Migration 106) */
export default function AuftragZusammen({ auftrag: a, onFertig }) {
  const dialog = useDialog(), [run, busy] = useAction()
  const offen = ['angenommen', 'in_arbeit'].includes(a.status) && a.fahrzeug_id
  const state = useLoad(() => (offen ? q(supabase.from('auftrag').select('id, auftragsnr, status, kundenwunsch, annahme_am').eq('fahrzeug_id', a.fahrzeug_id).eq('kunde_id', a.kunde_id).in('status', ['angenommen', 'in_arbeit', 'fertig']).order('annahme_am')).catch(() => []) : Promise.resolve([])), [a.id, a.status, a.fahrzeug_id])
  const andere = (state.data || []).filter((x) => x.id !== a.id)
  if (!offen || !andere.length) return null
  const holen = (x) => run(async () => {
    if (!(await dialog.confirm(`${x.auftragsnr} in diesen Auftrag (${a.auftragsnr}) übernehmen?\n\nPositionen, Arbeitszeiten, Bestellungen, Tickets und Leihwagen wandern hierher. ${x.auftragsnr} wird storniert und bleibt mit Unterschrift, Fotos und Dokumenten zum Nachsehen stehen. Zurück geht das nur von Hand.`, { title: 'Aufträge zusammenführen', ok: 'Zusammenführen' }))) return false
    try { await rpc('auftrag_zusammenfuehren', { p_ziel: a.id, p_quelle: x.id }) }
    catch (e) { throw /PGRST202|schema cache|does not exist/i.test(e.message) ? new Error('Dafür fehlt noch Migration 106 in der Datenbank.') : e }
    onFertig(); state.reload()
  }, `${x.auftragsnr} übernommen`)
  return (
    <div className="hinweis auftrag-zusammen">
      <b>Zu diesem Auto {andere.length === 1 ? 'ist noch ein Auftrag' : 'sind noch Aufträge'} offen</b>
      {andere.map((x) => <div key={x.id} className="zeile-zwischen"><span><a href={`#/auftraege/${x.id}`}>{x.auftragsnr}</a> vom {datum(x.annahme_am)}{x.kundenwunsch && `: ${x.kundenwunsch.slice(0, 120)}`}</span>
        <Btn className="small" disabled={busy} onClick={() => holen(x)}>Hierher übernehmen</Btn></div>)}
    </div>
  )
}
