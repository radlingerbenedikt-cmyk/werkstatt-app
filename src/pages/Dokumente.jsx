import { useState } from 'react'
import { supabase, q } from '../supabase'
import { AeltereLaden, Badge, Btn, Card, Loading, Modal, Page, Table, useAction, useLoad, useForm, In, Txt } from '../ui'
import { useAendern } from '../useAendern'
import { datum, datumZeit, isoDatum } from '../lib/format'
import { PLATZHALTER } from '../lib/dokumente'

/** Vorlagen bearbeiten und nach rechtlicher Prüfung freigeben */
export function Vorlagen({ bereich }) {
  const [offen, setOffen] = useState(null)
  const state = useLoad(() => q(supabase.from('dokument_vorlage').select('*').eq('bereich', bereich).order('sort')), [bereich])
  return <>
    <div className="hinweis">Die mitgelieferten Texte sind Entwürfe und keine Rechtsberatung. Lass sie vor dem Einsatz von einem Anwalt oder deiner Innung prüfen und gib sie dann frei.</div>
    <Card title="Vorlagen"><Loading state={state} /><Table rows={state.data} onRow={setOffen} cols={[
      { key: 'titel', label: 'Dokument' }, { key: 'u', label: 'Unterschrift', render: (v) => v.unterschrift ? 'ja' : 'nein' },
      { key: 'g', label: 'Freigabe', render: (v) => v.geprueft_am ? <Badge color="gruen">freigegeben {datum(v.geprueft_am)}</Badge> : <Badge color="gelb">ungeprüfter Entwurf</Badge> },
    ]} /></Card>
    {offen && <VorlageForm v={offen} onClose={() => setOffen(null)} onSaved={() => { setOffen(null); state.reload() }} />}
  </>
}

function VorlageForm({ v, onClose, onSaved }) {
  const [f, set] = useForm({ titel: v.titel, text: v.text, geprueft: !!v.geprueft_am })
  const [run, busy] = useAction()
  const aendern = useAendern(v)
  const geaendert = f.text !== v.text || f.titel !== v.titel
  const speichern = () => run(async () => {
    if (!f.titel.trim() || !f.text.trim()) throw new Error('Titel und Text dürfen nicht leer sein')
    if (!(await aendern('dokument_vorlage', { titel: f.titel.trim(), text: f.text, geprueft_am: f.geprueft ? (v.geprueft_am && !geaendert ? v.geprueft_am : isoDatum()) : null }))) return false
    onSaved()
  }, 'Vorlage gespeichert')
  return <Modal title={v.titel} onClose={onClose} wide footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
    <div className="form"><In f={f} set={set} k="titel" label="Titel" wide /><Txt f={f} set={set} k="text" label="Text (Zeilen mit ## sind Überschriften)" rows={18} />
      <In f={f} set={set} k="geprueft" type="checkbox" label="Rechtlich geprüft und freigegeben" wide /></div>
    {v.bereich === 'unfall' && <details><summary>Platzhalter</summary><ul>{Object.entries(PLATZHALTER).map(([k, l]) => <li key={k}><code>{`{{${k}}}`}</code> {l}</li>)}</ul></details>}
    <p className="muted">Schon unterschriebene Dokumente behalten ihren alten Wortlaut.</p>
  </Modal>
}

export default function Dokumente() {
  const [reiter, setReiter] = useState('liste')
  const [max, setMax] = useState(300)
  const state = useLoad(async () => {
    const doks = await q(supabase.from('dokument').select('id, titel, unterschrieben_am, widerrufen_am, erstellt_am, auftrag_id').order('erstellt_am', { ascending: false }).limit(max))
    const ids = [...new Set(doks.map((d) => d.auftrag_id))]
    const auftraege = ids.length ? await q(supabase.from('auftrag').select('id, auftragsnr, kunde(anzeigename), fahrzeug(kennzeichen)').in('id', ids)) : []
    return doks.map((d) => ({ ...d, auftrag: auftraege.find((a) => a.id === d.auftrag_id) }))
  }, [max])
  return <Page title="Dokumente" sub="Abtretungen, Zahlungsanweisungen und Schreiben an Versicherungen">
    <div className="reiter">{[['liste', 'Erstellt'], ['vorlagen', 'Vorlagen']].map(([k, l]) => <button key={k} className={reiter === k ? 'an' : ''} onClick={() => setReiter(k)}>{l}</button>)}</div>
    {reiter === 'vorlagen' ? <Vorlagen bereich="unfall" /> : <Card><p className="muted" style={{ marginTop: 0 }}>Neue Dokumente erstellst du direkt im Auftrag unter „Unfall & Versicherung“.</p><Loading state={state} />
      <Table rows={state.data} onRow={(x) => { window.location.hash = `#/auftraege/${x.auftrag_id}` }} empty="Noch keine Dokumente" cols={[
        { key: 'e', label: 'Datum', render: (x) => datumZeit(x.erstellt_am) }, { key: 'titel', label: 'Dokument' }, { key: 'a', label: 'Auftrag', render: (x) => x.auftrag?.auftragsnr },
        { key: 'k', label: 'Kunde', render: (x) => <>{x.auftrag?.kunde?.anzeigename} <span className="muted">{x.auftrag?.fahrzeug?.kennzeichen}</span></> },
        { key: 's', label: 'Status', render: (x) => x.widerrufen_am ? <Badge color="rot">widerrufen</Badge> : x.unterschrieben_am ? <Badge color="gruen">unterschrieben</Badge> : <Badge>erstellt</Badge> }]} /><AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Dokumente" /></Card>}
  </Page>
}
