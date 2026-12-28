import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Btn, Card, In, Loading, Modal, Page, Sel, useAction, useDialog, useForm, useLoad } from '../ui'
import { useRechte } from '../Rechte'
import Arbeitszeit from '../Arbeitszeit'
import { gibtEsNicht } from '../lib/ladefehler'
import { datum, isoDatum } from '../lib/format'

/** Team: Wer ist wann nicht da, und die Arbeitszeitkonten */
export default function Team() {
  const [sp, setSp] = useSearchParams(), r = sp.get('r') === 'zeit' ? 'zeit' : 'frei', { firma } = useFirma()
  if (firma && !('arbeitszeit_an' in firma)) return <Page title="Team"><p className="hinweis">Dieser Bereich braucht in der Datenbank noch die Erweiterung 117.</p></Page>
  return (
    <Page title="Team" sub="Wer ist wann nicht da, und wie stehen die Stunden?">
      <div className="reiter">{[['frei', 'Nicht da'], ['zeit', 'Arbeitszeit']].map(([k, l]) => <button key={k} type="button" aria-pressed={r === k} className={r === k ? 'an' : ''} onClick={() => setSp(k === 'frei' ? {} : { r: k }, { replace: true })}>{l}</button>)}</div>
      {r === 'frei' ? <NichtDa /> : <Arbeitszeit />}
    </Page>
  )
}

function NichtDa() {
  const chef = useRechte()('chef'), { firma } = useFirma(), dialog = useDialog(), [run, busy] = useAction(), [neu, setNeu] = useState(false), heute = isoDatum()
  const bis = isoDatum(new Date(Date.now() + 550 * 86400000))
  const state = useLoad(async () => (chef
    ? (await q(supabase.from('abwesenheit').select('id, von, bis, aus_konto, werkstatt_mitarbeiter(name)').eq('storniert', false).gte('bis', heute).order('von').limit(500))).map((a) => ({ ...a, name: a.werkstatt_mitarbeiter?.name }))
    : rpc('abwesend', { p_von: heute, p_bis: bis })), [chef])
  const weg = (a) => run(async () => {
    if (!(await dialog.confirm(`${a.name} ist dann vom ${datum(a.von)} bis ${datum(a.bis)} wieder eingeplant.`, { ok: 'Eintrag stornieren' }))) return false
    await q(supabase.from('abwesenheit').update({ storniert: true }).eq('id', a.id).select('id').single()); state.reload()
  }, 'Eintrag storniert')
  const l = state.data || []
  return (
    <Card title="Nicht da" actions={chef && <Btn variant="primary" className="small" onClick={() => setNeu(true)}>+ Eintragen</Btn>}>
      <p className="muted" style={{ marginTop: 0 }}>Steht auch im Terminplan, für alle sichtbar. Einen Grund speichert die App absichtlich nicht.{!chef && ' Eintragen kann das ein Chef.'}</p>
      <Loading state={state} />
      {state.data && !l.length && <p className="muted" style={{ margin: 0 }}>Niemand ist eingetragen.</p>}
      <ul className="zeitkonto">{l.map((a) => <li key={a.id || `${a.name}${a.von}`}><b>{a.name}</b><span>{a.von === a.bis ? datum(a.von) : `${datum(a.von)} bis ${datum(a.bis)}`}{a.aus_konto && <small className="muted">baut Überstunden ab</small>}</span>
        {chef && <Btn className="small" disabled={busy} aria-label={`Stornieren: ${a.name}, ${datum(a.von)}`} onClick={() => weg(a)}>Stornieren</Btn>}</li>)}</ul>
      {neu && <Eintragen mitKonto={firma?.arbeitszeit_an} onClose={() => setNeu(false)} fertig={() => { setNeu(false); state.reload() }} />}
    </Card>
  )
}

function Eintragen({ mitKonto, onClose, fertig }) {
  const [run, busy] = useAction(), [f, set] = useForm({ mitarbeiter_id: '', von: isoDatum(), bis: '', aus_konto: false })
  const leute = useLoad(() => q(supabase.from('werkstatt_mitarbeiter').select('id, name').eq('aktiv', true).order('sort').order('name')).catch((e) => { if (gibtEsNicht(e)) return []; throw e }))
  const speichern = () => run(async () => {
    if (!f.mitarbeiter_id) throw new Error('Bitte einen Mitarbeiter wählen.')
    if (!f.von) throw new Error('Bitte den ersten Tag eintragen.')
    const bis = f.bis || f.von
    if (bis < f.von) throw new Error('Der letzte Tag liegt vor dem ersten.')
    const da = await q(supabase.from('abwesenheit').select('id').eq('mitarbeiter_id', f.mitarbeiter_id).eq('storniert', false).lte('von', bis).gte('bis', f.von).limit(1))
    if (da.length) throw new Error('In dieser Zeit gibt es schon einen Eintrag. Bitte zuerst den alten stornieren.')
    await q(supabase.from('abwesenheit').insert({ mitarbeiter_id: f.mitarbeiter_id, von: f.von, bis, aus_konto: !!f.aus_konto }).select('id').single()); fertig()
  }, 'Eingetragen')
  return (
    <Modal title="Wer ist nicht da?" onClose={onClose} footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" disabled={busy} onClick={speichern}>Eintragen</Btn></>}>
      <Loading state={leute} />
      {leute.data && !leute.data.length && <p className="hinweis">Noch kein Mitarbeiter angelegt. Das geht unter Einstellungen → Werkstatt einrichten.</p>}
      <div className="form"><Sel f={f} set={set} k="mitarbeiter_id" label="Mitarbeiter" leer="Bitte wählen" options={(leute.data || []).map((m) => ({ value: m.id, label: m.name }))} />
        <In f={f} set={set} k="von" label="Erster Tag" type="date" /><In f={f} set={set} k="bis" label="Letzter Tag" type="date" min={f.von} hint="Leer: nur dieser eine Tag" />
        {mitKonto && <In f={f} set={set} k="aus_konto" label="Überstunden abbauen: Die Stunden gehen vom Konto ab" type="checkbox" wide />}</div>
    </Modal>
  )
}
