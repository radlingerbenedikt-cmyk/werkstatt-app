import { bruttoAus } from '../lib/durchsicht'
import { zahlLesen, zahlOder } from '../lib/zahl'
import { pruefen, zwischen } from '../lib/gueltig'
import { GRUPPEN, fehlende, freieNummer, grosseKarte, karteUebernehmen, preisOffen } from '../lib/speisekarte-liste'
import { KarteUebernehmen, KartenPreise } from '../Kartenpreise'
import { passt } from '../lib/suchtext'
import { KarteDrucken } from './Scannen'
import { useState } from 'react'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Card, Field, In, Loading, Modal, Page, SearchSelect, Table, useAction, useDialog, useLoad } from '../ui'
import { useAendern } from '../useAendern'
import { eur, num } from '../lib/format'
import { artikelText, sucheArtikel } from '../lib/daten'
import { ZusatzpreiseKarte } from '../Durchsicht'
import ZusatzErtrag from '../ZusatzErtrag'

export default function Pakete() {
  const [form, setForm] = useState(null), [vorschlag, setVorschlag] = useState(false), [drucken, setDrucken] = useState(false), [karte200, setKarte200] = useState(false), [preise, setPreise] = useState(false), [suche, setSuche] = useState('')
  const state = useLoad(async () => {
    const pakete = await q(supabase.from('paket').select('*, paket_position(*)').order('nr', { nullsFirst: false }).order('sort').order('name'))
    const ids = [...new Set(pakete.flatMap((p) => p.paket_position.map((x) => x.artikel_id)).filter(Boolean))]
    const ek = new Map((ids.length ? await q(supabase.from('artikel').select('id, ek_netto').in('id', ids)) : []).map((a) => [a.id, Number(a.ek_netto)]))
    return pakete.map((p) => ({ ...p, paket_position: p.paket_position.map((x) => ({ ...x, ek: ek.get(x.artikel_id) || 0 })) }))
  }, [])
  const gross = grosseKarte(state.data), zeilen = suche.trim() ? state.data?.filter((p) => String(p.nr) === suche.trim() || passt(suche, [p.name, p.beschreibung])) : state.data
  const offen = (state.data || []).filter((p) => p.aktiv && preisOffen(p)).length
  return (
    <Page title="Speisekarte & Pakete" sub="Feste Arbeiten und Kleinigkeiten mit Nummer: scannen, eintippen oder anklicken"
      actions={<><Btn onClick={() => setDrucken(true)}>Drucken</Btn>{state.data?.length > 0 && <Btn onClick={() => setPreise(true)}>Preise ändern</Btn>}{state.data && !gross && fehlende(state.data).length > 0 && <Btn onClick={() => setVorschlag(true)}>Vorschläge</Btn>}<Btn variant="primary" onClick={() => setForm('neu')}>+ Neues Paket</Btn></>}>
      {state.data && karteUebernehmen(state.data).neu.some((x) => x.gruppe === 'arbeit') && !gross && <div className="hinweis zeile-zwischen"><span><b>Deine Werkstatt-Speisekarte 1–200</b> ist bereit. Vorhandene Arbeiten und Preise bleiben.</span><Btn variant="primary" onClick={() => setKarte200(true)}>Übernehmen</Btn></div>}
      {gross && offen > 0 && <div className="hinweis zeile-zwischen"><span>Bei {offen} Arbeiten fehlt noch der Preis.</span><Btn variant="primary" onClick={() => setPreise(true)}>Preise eintragen</Btn></div>}
      <Card>
        <Loading state={state} />
        {state.data?.length > 30 && <input type="search" aria-label="Auf der Karte suchen" placeholder="Nummer oder Arbeit suchen" value={suche} onChange={(e) => setSuche(e.target.value)} style={{ marginBottom: 10 }} />}
        <Table rows={zeilen} empty="Noch keine Pakete – lege z. B. „Ölwechsel-Paket“ an." onRow={setForm} cols={[
          { key: 'nr', handy: 'weg', label: 'Nr.', render: (p) => p.nr ? <b className="karten-nr">{p.nr}</b> : <span className="muted">–</span> },
          { key: 'name', handy: 'l1', label: 'Paket', render: (p) => <>{p.nr && <span className="nur-handy"><b className="karten-nr">{p.nr}</b> </span>}<b>{p.name}</b>{!p.aktiv && <> <Badge>inaktiv</Badge></>}{p.gruppe !== 'arbeit' && <div className="muted" style={{ fontSize: '.85rem' }}>{GRUPPEN.find((g) => g[0] === p.gruppe)?.[1]}</div>}{p.beschreibung && <div className="muted" style={{ fontSize: '.85rem' }}>{p.beschreibung}</div>}</> },
          { key: 'inhalt', handy: 'l2', label: 'Inhalt', render: (p) => <span className="muted">{[...p.paket_position].sort((a, b) => a.pos - b.pos).map((x) => `${num(x.menge)} ${x.einheit} ${x.bezeichnung}`).join(' · ')}</span> },
          { key: 'preis', handy: 'r1', label: 'Preis', align: 'r', render: (p) => preisOffen(p) ? <Badge color="gelb">Preis offen</Badge> : p.festpreis_netto != null ? <><b>{eur(p.festpreis_netto)}</b> netto<div className="muted" style={{ fontSize: '.8rem' }}>{eur(bruttoAus(p.festpreis_netto, p.ust_satz))} brutto</div></> : <span className="muted">Einzelpreise</span> },
          { key: 'ek', handy: 'r2', label: 'Wareneinsatz', align: 'r', render: (p) => <><span className="nur-handy">EK </span>{eur(p.paket_position.reduce((s, x) => s + Number(x.menge) * x.ek, 0))}</> },
        ]} />
      </Card>
      <p className="muted" style={{ fontSize: '.85rem' }}>Mit Festpreis erscheint auf der Rechnung eine Zeile mit dem Paketpreis, die enthaltenen Teile stehen darunter mit 0 € – so stimmen Lagerbestand und Rohertrag. Ohne Festpreis werden die normalen Preise genommen (Arbeit in „Std“ mit deinem Stundensatz).</p>
      {state.data && <ZusatzErtrag pakete={state.data} />}
      <ZusatzpreiseKarte />
      {drucken && <KarteDrucken onClose={() => setDrucken(false)} />}
      {karte200 && <KarteUebernehmen pakete={state.data} onClose={() => setKarte200(false)} onSaved={() => { setKarte200(false); state.reload() }} />}
      {preise && <KartenPreise pakete={state.data} onClose={() => setPreise(false)} onSaved={() => { setPreise(false); state.reload() }} />}
      {vorschlag && <Vorschlaege pakete={state.data} onClose={() => setVorschlag(false)} onSaved={() => { setVorschlag(false); state.reload() }} />}
      {form && <PaketForm alle={state.data || []} paket={form === 'neu' ? null : form} onClose={() => setForm(null)} onSaved={() => { setForm(null); state.reload() }} />}
    </Page>
  )
}

/** Übliche Arbeiten auf einmal anlegen. Zeiten und Preise danach je Zeile anpassen */
function Vorschlaege({ pakete, onClose, onSaved }) {
  const l = fehlende(pakete), [run, busy] = useAction(), [weg, setWeg] = useState(() => new Set())
  const nehmen = l.filter(([nr]) => !weg.has(nr))
  const speichern = () => run(async () => {
    const neu = await q(supabase.from('paket').insert(nehmen.map(([nr, gruppe, name]) => ({ nr, gruppe, name, sort: nr }))).select('id, nr'))
    try {
      await q(supabase.from('paket_position').insert(neu.map((p) => { const v = l.find(([nr]) => nr === p.nr); return { paket_id: p.id, pos: 1, bezeichnung: v[2], menge: v[3], einheit: 'Std' } })))
    } catch (e) { await q(supabase.from('paket').delete().in('id', neu.map((p) => p.id))).catch(() => {}); throw e }
    onSaved()
  }, `${nehmen.length} Arbeiten angelegt`)
  return (
    <Modal title="Vorschläge übernehmen" onClose={onClose} footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy || !nehmen.length}>{nehmen.length} übernehmen</Btn></>}>
      <p className="muted" style={{ marginTop: 0 }}>Die Zeiten sind Vorschläge und werden mit deinem Stundensatz berechnet. Danach jede Zeile antippen, um Zeit oder Festpreis zu ändern.</p>
      {GRUPPEN.map(([g, titel]) => l.some((v) => v[1] === g) && <fieldset key={g} className="vorschlaege"><legend>{titel}</legend>
        {l.filter((v) => v[1] === g).map(([nr, , name, std]) => <label key={nr} className="field check"><input type="checkbox" checked={!weg.has(nr)} onChange={(e) => setWeg((s) => { const n = new Set(s); if (e.target.checked) n.delete(nr); else n.add(nr); return n })} /><span><b>{nr}</b> {name} <span className="muted">{num(std * 60)} Min.</span></span></label>)}
      </fieldset>)}
    </Modal>
  )
}

const BETRAG = zwischen(0, 1000000)

function PaketForm({ paket, alle, onClose, onSaved }) {
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [k, setK] = useState({ name: paket?.name || '', beschreibung: paket?.beschreibung || '', festpreis: paket?.festpreis_netto ?? '', aktiv: paket?.aktiv ?? true, gruppe: paket?.gruppe || 'arbeit', nr: paket ? paket.nr ?? '' : freieNummer(alle, 'arbeit') ?? '' })
  const [pos, setPos] = useState(() => [...(paket?.paket_position || [])].sort((a, b) => a.pos - b.pos)
    .map((x) => ({ artikel_id: x.artikel_id, bezeichnung: x.bezeichnung, menge: x.menge, einheit: x.einheit, einzelpreis_netto: x.einzelpreis_netto ?? '' })))
  const [sk, setSk] = useState(0)
  const upd = (i, w) => setPos((p) => p.map((x, j) => (j === i ? { ...x, ...w } : x)))
  const zahl = zahlLesen
  const aendern = useAendern(paket)
  const [da, setDa] = useState(paket)   // nach einem Abbruch schon angelegt: beim zweiten Versuch weiterschreiben

  const speichern = () => run(async () => {
    if (!k.name.trim()) throw new Error('Name fehlt')
    pruefen([['Festpreis', k.festpreis, BETRAG], ...pos.map((x, i) => [`Menge ${i + 1}`, x.menge, zwischen(0, 100000)])])
    if (!pos.length && zahl(k.festpreis) == null) throw new Error('Bitte einen Festpreis oder mindestens eine Position eintragen')
    const nr = String(k.nr).trim() ? Number(k.nr) : null
    if (nr !== null && (!Number.isInteger(nr) || nr < 1 || nr > 999)) throw new Error('Die Nummer muss zwischen 1 und 999 liegen')
    const doppelt = nr && alle.find((p) => p.nr === nr && p.id !== da?.id)
    if (doppelt) throw new Error(`Nummer ${nr} gehört schon zu „${doppelt.name}“`)
    const mengen = pos.map((x) => zahl(x.menge)), preise = pos.map((x) => zahl(x.einzelpreis_netto))   // vor dem Speichern prüfen
    const daten = { name: k.name.trim(), beschreibung: k.beschreibung.trim() || null, festpreis_netto: zahl(k.festpreis), aktiv: k.aktiv, nr, gruppe: k.gruppe }
    if (da && da === paket) {   // Positionen werden im Ganzen ersetzt: vorher sehen, ob jemand anderes dran war
      const stand = (l) => JSON.stringify(l.map((x) => [x.id, x.bezeichnung, Number(x.menge), x.einzelpreis_netto == null ? null : Number(x.einzelpreis_netto)]).sort())
      const dort = await q(supabase.from('paket_position').select('id, bezeichnung, menge, einzelpreis_netto').eq('paket_id', da.id))
      if (stand(dort) !== stand(paket.paket_position || []) && !(await dialog.confirm('Inzwischen hat jemand anderes die Positionen dieses Pakets geändert. Mit deinen überschreiben?', { ok: 'Meine speichern', title: 'Gleichzeitig geändert' }))) return false
    }
    const p = da ? await aendern('paket', daten) : await q(supabase.from('paket').insert(daten).select().single())
    if (!p) return false
    setDa(p)
    // Erst die neuen anlegen, dann die alten löschen: Bricht das Netz dazwischen ab, ist das Paket nicht leer
    const alte = da ? (await q(supabase.from('paket_position').select('id').eq('paket_id', p.id))).map((x) => x.id) : []
    if (pos.length) await q(supabase.from('paket_position').insert(pos.map((x, i) => ({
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
        <Field label="Nummer auf der Karte" hint="1 bis 999, leer = nicht auf der Karte"><input inputMode="numeric" value={k.nr} onChange={(e) => setK({ ...k, nr: e.target.value })} /></Field>
        <Field label="Gruppe"><select value={k.gruppe} onChange={(e) => setK({ ...k, gruppe: e.target.value, ...(paket ? {} : { nr: freieNummer(alle, e.target.value) ?? '' }) })}>{GRUPPEN.map(([g, l]) => <option key={g} value={g}>{l}</option>)}</select></Field>
        <In f={k} set={(n) => (e) => setK((x) => ({ ...x, [n]: e.target.value }))} k="festpreis" label="Festpreis netto (€)" pruefe={BETRAG} inputMode="decimal" hint={zahlOder(k.festpreis) ? `= ${eur(zahlOder(k.festpreis) * 1.19)} brutto` : 'leer = Einzelpreise'} />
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
