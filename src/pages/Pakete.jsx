import { bruttoAus } from '../lib/durchsicht'
import { zahlLesen } from '../lib/zahl'
import { useState } from 'react'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Card, Field, Loading, Modal, Page, SearchSelect, Table, useAction, useDialog, useLoad } from '../ui'
import { eur, num } from '../lib/format'
import { artikelText, sucheArtikel } from '../lib/daten'
import { ZusatzpreiseKarte } from '../Durchsicht'

export default function Pakete() {
  const [form, setForm] = useState(null)
  const state = useLoad(async () => {
    const pakete = await q(supabase.from('paket').select('*, paket_position(*)').order('sort').order('name'))
    const ids = [...new Set(pakete.flatMap((p) => p.paket_position.map((x) => x.artikel_id)).filter(Boolean))]
    const ek = new Map((ids.length ? await q(supabase.from('artikel').select('id, ek_netto').in('id', ids)) : []).map((a) => [a.id, Number(a.ek_netto)]))
    return pakete.map((p) => ({ ...p, paket_position: p.paket_position.map((x) => ({ ...x, ek: ek.get(x.artikel_id) || 0 })) }))
  }, [])
  return (
    <Page title="Festpreis-Pakete" sub="Ölwechsel, Klimaservice, Bremsen … mit einem Klick in den Auftrag"
      actions={<Btn variant="primary" onClick={() => setForm('neu')}>+ Neues Paket</Btn>}>
      <Card>
        <Loading state={state} />
        <Table rows={state.data} empty="Noch keine Pakete – lege z. B. „Ölwechsel-Paket“ an." onRow={setForm} cols={[
          { key: 'name', label: 'Paket', render: (p) => <><b>{p.name}</b>{!p.aktiv && <> <Badge>inaktiv</Badge></>}{p.beschreibung && <div className="muted" style={{ fontSize: '.85rem' }}>{p.beschreibung}</div>}</> },
          { key: 'inhalt', label: 'Inhalt', render: (p) => <span className="muted">{[...p.paket_position].sort((a, b) => a.pos - b.pos).map((x) => `${num(x.menge)} ${x.einheit} ${x.bezeichnung}`).join(' · ')}</span> },
          { key: 'preis', label: 'Preis', align: 'r', render: (p) => p.festpreis_netto != null ? <><b>{eur(p.festpreis_netto)}</b> netto<div className="muted" style={{ fontSize: '.8rem' }}>{eur(bruttoAus(p.festpreis_netto, p.ust_satz))} brutto</div></> : <span className="muted">Einzelpreise</span> },
          { key: 'ek', label: 'Wareneinsatz', align: 'r', render: (p) => eur(p.paket_position.reduce((s, x) => s + Number(x.menge) * x.ek, 0)) },
        ]} />
      </Card>
      <p className="muted" style={{ fontSize: '.85rem' }}>Mit Festpreis erscheint auf der Rechnung eine Zeile mit dem Paketpreis, die enthaltenen Teile stehen darunter mit 0 € – so stimmen Lagerbestand und Rohertrag. Ohne Festpreis werden die normalen Preise genommen (Arbeit in „Std“ mit deinem Stundensatz).</p>
      <ZusatzpreiseKarte />
      {form && <PaketForm paket={form === 'neu' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); state.reload() }} />}
    </Page>
  )
}

function PaketForm({ paket, onClose, onSaved }) {
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [k, setK] = useState({ name: paket?.name || '', beschreibung: paket?.beschreibung || '', festpreis: paket?.festpreis_netto ?? '', aktiv: paket?.aktiv ?? true })
  const [pos, setPos] = useState(() => [...(paket?.paket_position || [])].sort((a, b) => a.pos - b.pos)
    .map((x) => ({ artikel_id: x.artikel_id, bezeichnung: x.bezeichnung, menge: x.menge, einheit: x.einheit, einzelpreis_netto: x.einzelpreis_netto ?? '' })))
  const [sk, setSk] = useState(0)
  const upd = (i, w) => setPos((p) => p.map((x, j) => (j === i ? { ...x, ...w } : x)))
  const zahl = zahlLesen
  const [da, setDa] = useState(paket)   // nach einem Abbruch schon angelegt: beim zweiten Versuch weiterschreiben

  const speichern = () => run(async () => {
    if (!k.name.trim()) throw new Error('Name fehlt')
    if (!pos.length) throw new Error('Mindestens eine Position')
    const mengen = pos.map((x) => zahl(x.menge)), preise = pos.map((x) => zahl(x.einzelpreis_netto))   // vor dem Speichern prüfen
    const daten = { name: k.name.trim(), beschreibung: k.beschreibung.trim() || null, festpreis_netto: zahl(k.festpreis), aktiv: k.aktiv }
    const p = da ? await q(supabase.from('paket').update(daten).eq('id', da.id).select().single()) : await q(supabase.from('paket').insert(daten).select().single())
    setDa(p)
    // Erst die neuen anlegen, dann die alten löschen: Bricht das Netz dazwischen ab, ist das Paket nicht leer
    const alte = da ? (await q(supabase.from('paket_position').select('id').eq('paket_id', p.id))).map((x) => x.id) : []
    await q(supabase.from('paket_position').insert(pos.map((x, i) => ({
      paket_id: p.id, pos: i + 1, artikel_id: x.artikel_id || null, bezeichnung: x.bezeichnung.trim() || 'Position', menge: mengen[i] || 1, einheit: x.einheit || 'Stk', einzelpreis_netto: preise[i],
    }))))
    if (alte.length) await q(supabase.from('paket_position').delete().in('id', alte))
    onSaved()
  }, 'Paket gespeichert')
  const loeschen = async () => {
    if (!(await dialog.confirm(`Paket „${paket.name}“ löschen? Bereits erstellte Aufträge bleiben unverändert.`, { ok: 'Löschen', danger: true }))) return false
    run(async () => { await q(supabase.from('paket').delete().eq('id', paket.id)); onSaved() })
  }

  return (
    <Modal title={paket ? `Paket: ${paket.name}` : 'Neues Paket'} onClose={onClose} wide
      footer={<>{paket && <Btn variant="danger" onClick={loeschen}>Löschen</Btn>}<span style={{ flex: 1 }} /><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
      <div className="form">
        <Field label="Name *"><input value={k.name} onChange={(e) => setK({ ...k, name: e.target.value })} placeholder="z. B. Ölwechsel-Paket" autoFocus /></Field>
        <Field label="Festpreis netto (€)" hint={zahl(k.festpreis) ? `= ${eur(zahl(k.festpreis) * 1.19)} brutto` : 'leer = Einzelpreise'}><input inputMode="decimal" value={k.festpreis} onChange={(e) => setK({ ...k, festpreis: e.target.value })} /></Field>
        <Field label="Beschreibung (steht auf der Rechnung)" wide><input value={k.beschreibung} onChange={(e) => setK({ ...k, beschreibung: e.target.value })} placeholder="z. B. bis 5 l Markenöl, Ölfilter, Entsorgung" /></Field>
        <label className="field check"><input type="checkbox" checked={k.aktiv} onChange={(e) => setK({ ...k, aktiv: e.target.checked })} /><span>aktiv</span></label>
      </div>
      <h3 style={{ margin: '16px 0 8px', fontSize: '1rem' }}>Inhalt</h3>
      {pos.map((x, i) => (
        <div key={i} className="paket-zeile">
          <input aria-label={`Menge ${i + 1}`} value={x.menge} inputMode="decimal" onChange={(e) => upd(i, { menge: e.target.value })} style={{ width: 70 }} />
          <input aria-label={`Einheit ${i + 1}`} value={x.einheit} onChange={(e) => upd(i, { einheit: e.target.value })} style={{ width: 70 }} />
          <input aria-label={`Bezeichnung ${i + 1}`} value={x.bezeichnung} onChange={(e) => upd(i, { bezeichnung: e.target.value })} style={{ flex: 1 }} />
          {k.festpreis === '' && <input aria-label={`Preis ${i + 1}`} value={x.einzelpreis_netto} inputMode="decimal" placeholder={x.artikel_id ? 'VK' : x.einheit === 'Std' ? 'Std-Satz' : '€'} onChange={(e) => upd(i, { einzelpreis_netto: e.target.value })} style={{ width: 90 }} />}
          {x.artikel_id && <Badge color="blau">Lager</Badge>}
          <button className="link" aria-label="entfernen" onClick={() => setPos((p) => p.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <div className="actions" style={{ marginTop: 8, alignItems: 'end' }}>
        <div style={{ flex: 1, minWidth: 240 }}>
          <SearchSelect key={sk} label="Artikel hinzufügen" search={sucheArtikel} render={artikelText}
            onSelect={(a) => { setPos((p) => [...p, { artikel_id: a.id, bezeichnung: a.bezeichnung, menge: a.einheit === 'L' ? 5 : 1, einheit: a.einheit, einzelpreis_netto: '' }]); setSk((s) => s + 1) }} />
        </div>
        <Btn onClick={() => setPos((p) => [...p, { artikel_id: null, bezeichnung: 'Arbeitszeit', menge: 0.5, einheit: 'Std', einzelpreis_netto: '' }])}>+ Arbeitszeit</Btn>
        <Btn onClick={() => setPos((p) => [...p, { artikel_id: null, bezeichnung: '', menge: 1, einheit: 'Stk', einzelpreis_netto: '' }])}>+ Freie Position</Btn>
      </div>
    </Modal>
  )
}

/** Auswahl eines Pakets → in den Auftrag übernehmen */
export function PaketWahl({ auftragId, onClose, onDone }) {
  const [run, busy] = useAction()
  const state = useLoad(() => q(supabase.from('paket').select('*').eq('aktiv', true).order('sort').order('name')), [])
  const nehmen = (p) => run(async () => {
    await rpc('paket_einfuegen', { p_auftrag: auftragId, p_paket: p.id })
    onDone()
    onClose()
  }, `${p.name} übernommen`)
  return (
    <Modal title="Paket hinzufügen" onClose={onClose}>
      <Loading state={state} />
      {state.data && !state.data.length && <p className="muted">Noch keine Pakete – unter Stammdaten → Festpreis-Pakete anlegen.</p>}
      <div className="paket-wahl">
        {(state.data || []).map((p) => (
          <button key={p.id} disabled={busy} onClick={() => nehmen(p)}>
            <b>{p.name}</b>
            <span>{p.festpreis_netto != null ? `${eur(bruttoAus(p.festpreis_netto, p.ust_satz))} brutto` : 'Einzelpreise'}</span>
            {p.beschreibung && <small className="muted">{p.beschreibung}</small>}
          </button>
        ))}
      </div>
    </Modal>
  )
}
