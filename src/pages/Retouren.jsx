import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { Page, Card, Stat, Table, Btn, Badge, Loading, useLoad, useAction, useDialog } from '../ui'
import { eur, datum, isoDatum } from '../lib/format'
import { retourenUebersicht, retourenBetrag, retourenFolge } from '../lib/retouren'

const leer = () => ({ lieferant: '', referenz: '', art: 'retoure', betrag: '', frist: isoDatum() })
const STATUS = { offen: ['Offen', 'gelb'], versandt: ['Zurückgegeben', 'blau'], gutgeschrieben: ['Gutgeschrieben', 'gruen'], abgelehnt: ['Entfällt', 'grau'] }
const KNOPF = { versandt: 'Zurückgegeben', gutgeschrieben: 'Gutschrift da', abgelehnt: 'Entfällt' }

/** Altteile (kommen seit Migration 066 von selbst aus dem Wareneingang) und Retouren verfolgen */
export default function Retouren() {
  const nav = useNavigate()
  const [form, setForm] = useState(leer)
  const [filter, setFilter] = useState('aktiv')
  const [run, busy] = useAction()
  const dialog = useDialog()
  const state = useLoad(() => q(supabase.from('v_retouren').select('*').order('frist')))
  const rows = state.data || [], heute = isoDatum(), a = retourenUebersicht(rows, heute)
  const ohnePfand = rows.filter((r) => r.status === 'offen' && r.betrag == null).length
  const feld = (k) => ({ value: form[k], onChange: (e) => setForm((f) => ({ ...f, [k]: e.target.value })) })

  const speichern = (e) => {
    e.preventDefault()
    run(async () => {
      await q(supabase.from('retourenfall').insert({ ...form, lieferant: form.lieferant.trim(), referenz: form.referenz.trim(), betrag: retourenBetrag(form.betrag) }))
      setForm(leer())
      state.reload()
    }, 'Rückgabe erfasst')
  }
  const wechseln = (r, status) => run(async () => {
    if (!await dialog.confirm(`„${r.referenz}“ auf „${STATUS[status][0]}“ setzen?`, { ok: KNOPF[status] })) return false
    const geaendert = await q(supabase.from('retourenfall').update({ status }).eq('id', r.id).eq('status', r.status).select('id'))
    if (!geaendert?.length) throw new Error('Status inzwischen geändert. Bitte aktualisieren.')
    state.reload()
  }, { text: `Gespeichert: ${STATUS[status][0]}`, zurueck: () => run(async () => { await q(supabase.from('retourenfall').update({ status: r.status }).eq('id', r.id).eq('status', status)); state.reload() }, `Wieder ${STATUS[r.status][0]}`) })
  const pfand = (r) => run(async () => {
    const stueck = Number(r.menge) > 1 ? ` für alle ${Number(r.menge)} Stück` : ''
    const v = await dialog.prompt(`Pfand netto${stueck} in Euro (steht auf dem Lieferschein oder der Rechnung). Die App merkt sich den Betrag für dieses Teil.`,
      { title: r.referenz, value: r.betrag == null ? '' : String(r.betrag).replace('.', ','), ok: 'Speichern' })
    if (v == null) return false
    await rpc('altteil_pfand', { p_fall: r.id, p_betrag: retourenBetrag(v), p_merken: true })
    state.reload()
  }, 'Pfand gespeichert')

  return (
    <Page title="Rückgabe & Altteile" sub="Austauschteile stehen hier von selbst, sobald sie im Wareneingang sind">
      <Card title="Zurückzugeben" actions={<>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Anzeige"><option value="aktiv">Offen und zurückgegeben</option><option value="alle">Alle</option></select>
        <Btn onClick={state.reload}>Aktualisieren</Btn></>}>
        <Loading state={state} />
        {state.data && <>
          <div className="stats">
            <Stat label="Noch zu erwarten" value={eur(a.offen)} sub={`davon Altteilpfand ${eur(a.pfand)}`} />
            <Stat label="Pfandbetrag fehlt" value={ohnePfand} color={ohnePfand ? 'warn' : ''} />
            <Stat label="Frist überschritten" value={a.ueberfaellig} color={a.ueberfaellig ? 'warn' : ''} />
            <Stat label="Gutgeschrieben" value={eur(a.gutgeschrieben)} />
          </div>
          <Table rows={rows.filter((r) => filter === 'alle' || retourenFolge(r.status).length)} empty="Nichts zurückzugeben" cols={[
            { key: 'referenz', handy: 'l1', label: 'Teil', render: (r) => <><b>{r.menge != null && `${Number(r.menge)} × `}{r.referenz}</b> {r.art === 'retoure' && <Badge>Retoure</Badge>}</> },
            { key: 'lieferant', handy: 'l2', label: 'Händler' },
            { key: 'fahrzeuge', handy: 'l3', label: 'Altteil liegt bei', render: (r) => r.auftrag_id ? <button type="button" className="link" onClick={() => nav(`/auftraege/${r.auftrag_id}`)}>{r.fahrzeuge}</button> : r.fahrzeuge || (r.art === 'altteilpfand' && r.menge != null ? <span className="muted">noch keinem Auftrag</span> : '') },
            { key: 'betrag', handy: 'r2', label: 'Pfand', align: 'r', render: (r) => r.status === 'offen' && r.menge != null
              ? <button type="button" className="link" disabled={busy} onClick={() => pfand(r)}>{r.betrag == null ? 'eintragen' : eur(r.betrag)}</button> : r.betrag == null ? '–' : eur(r.betrag) },
            { key: 'frist', handy: 'r3', label: 'Bis', render: (r) => { const spaet = r.frist < heute && retourenFolge(r.status).length > 0; return <span style={spaet ? { color: 'var(--err-text)', fontWeight: 650 } : undefined}>{datum(r.frist)}{spaet && ' überschritten'}</span> } },
            { key: 'status', handy: 'r1', label: 'Status', render: (r) => <Badge color={STATUS[r.status][1]}>{STATUS[r.status][0]}</Badge> },
            { key: 'aktion', handy: 'l4', label: '', render: (r) => <span className="retoure-aktion">{retourenFolge(r.status).map((s) => <Btn key={s} className={`small ${s === 'abgelehnt' ? '' : 'primary'}`} disabled={busy} onClick={() => wechseln(r, s)}>{KNOPF[s]}</Btn>)}</span> },
          ]} />
          <p className="muted">Erkannt wird ein Teil am Haken „Austauschteil“ im Artikel oder am Namen, zum Beispiel „Austausch-Anlasser“. Die Frist ist mit 90 Tagen angenommen, maßgeblich ist die deines Händlers. Gebucht wird hier nichts, die Gutschrift erfasst du wie gewohnt.</p>
        </>}
      </Card>
      <details className="card aufklapp"><summary>Andere Rückgabe von Hand erfassen</summary>
        <form onSubmit={speichern}><div className="toolbar">
          <label>Lieferant <input required maxLength={200} {...feld('lieferant')} /></label>
          <label>Artikel / Belegreferenz <input required maxLength={300} {...feld('referenz')} /></label>
          <label>Art <select {...feld('art')}><option value="retoure">Retoure</option><option value="altteilpfand">Altteilpfand</option></select></label>
          <label>Erwarteter Betrag (€) <input required inputMode="decimal" {...feld('betrag')} /></label>
          <label>Rückgabefrist <input required type="date" {...feld('frist')} /></label>
          <Btn type="submit" disabled={busy}>Erfassen</Btn>
        </div></form>
      </details>
    </Page>
  )
}
