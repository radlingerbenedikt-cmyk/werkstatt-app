import { bestandJetzt } from '../bestand'
import LoeschKnopf from '../LoeschKnopf'
import { zahlFeld, zahlLesen } from '../lib/zahl'
import Icon from '../Icon'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { Badge, Btn, Card, Loading, Page, SearchSelect, Stat, Table, useAction, useDialog, useLoad } from '../ui'
import { datum, datumZeit, eur, isoDatum, num } from '../lib/format'
import { artikelText, sucheArtikel } from '../lib/daten'
import Scanner, { artikelZuCode } from '../Scanner'

export default function Inventuren() {
  const nav = useNavigate()
  const [run, busy] = useAction(), dialog = useDialog()
  const state = useLoad(async () => {
    // Positionen getrennt lesen: eingebettet schneidet der Server nach 1000 gezählten Artikeln ab
    const [liste, pos] = await Promise.all([
      q(supabase.from('inventur').select('*').order('erstellt_am', { ascending: false })),
      q(supabase.from('inventur_position').select('id, inventur_id, soll, ist')),
    ])
    const je = Map.groupBy ? Map.groupBy(pos, (p) => p.inventur_id) : pos.reduce((m, p) => m.set(p.inventur_id, [...(m.get(p.inventur_id) || []), p]), new Map())
    return liste.map((i) => ({ ...i, inventur_position: je.get(i.id) || [] }))
  }, [])
  const neu = async () => {
    const da = (state.data || []).find((i) => i.status === 'offen')
    const name = await dialog.prompt(da ? `„${da.bezeichnung}“ ist noch offen. Trotzdem eine weitere Zählung beginnen?` : 'Neue Zählung beginnen. Gezählt wird mit dem Bestand von heute.', { label: 'Name, z. B. Regal A oder Jahresende', title: 'Neue Zählung', value: `Inventur ${datum(new Date())}${da ? ' (2)' : ''}`, ok: 'Beginnen' })
    if (!name?.trim()) return false
    return anlegen(name.trim())
  }
  const anlegen = (name) => run(async () => {
    const i = await q(supabase.from('inventur').insert({ bezeichnung: name, stichtag: isoDatum() }).select().single())
    nav(`/inventur/${i.id}`)
  })
  return (
    <Page title="Inventur" sub="Bestände zählen – am Handy mit Scanner – und Differenzen buchen"
      actions={<Btn variant="primary" onClick={neu} disabled={busy}>+ Neue Zählung</Btn>}>
      <Card>
        <Loading state={state} />
        <Table rows={state.data} empty="Noch keine Inventur" onRow={(i) => nav(`/inventur/${i.id}`)} cols={[
          { key: 'bezeichnung', label: 'Inventur' },
          { key: 'stichtag', label: 'Stichtag', render: (i) => datum(i.stichtag) },
          { key: 'n', label: 'Gezählt', align: 'r', render: (i) => i.inventur_position.length },
          { key: 'd', label: 'Abweichungen', align: 'r', render: (i) => i.inventur_position.filter((p) => Number(p.ist) !== Number(p.soll)).length },
          { key: 'status', label: 'Status', render: (i) => i.status === 'gebucht' ? <Badge color="gruen">gebucht {datum(i.gebucht_am)}</Badge> : <Badge color="gelb">offen</Badge> },
        ]} />
      </Card>
      <p className="muted" style={{ fontSize: '.85rem' }}>Zum Jahresende (Stichtagsinventur) alle Artikel zählen – oder laufend einzelne Regale (permanente Inventur). Gebucht werden nur gezählte Artikel: Differenz = gezählt − Buchbestand im Moment des Zählens.</p>
    </Page>
  )
}

export function InventurDetail() {
  const { id } = useParams(), nav = useNavigate()
  const dialog = useDialog()
  const [run, busy] = useAction()
  const [akt, setAkt] = useState(null)        // gerade zu zählender Artikel
  const [ist, setIst] = useState('')
  const [scan, setScan] = useState(false)
  const [sk, setSk] = useState(0)
  const state = useLoad(async () => {
    const [i, pos, bestand] = await Promise.all([
      q(supabase.from('inventur').select('*').eq('id', id).single()),
      q(supabase.from('inventur_position').select('*, artikel(artikelnr, bezeichnung, einheit, lagerplatz, ek_netto)').eq('inventur_id', id).order('gezaehlt_am', { ascending: false })),
      q(supabase.from('v_lagerbestand').select('id, bestand')),
    ])
    return { i, pos, bestand }
  }, [id])

  if (!state.data) return <Page title="Inventur"><Loading state={state} /></Page>
  const { i, pos, bestand } = state.data
  const offen = i.status === 'offen'
  const soll = (aid) => Number(bestand.find((b) => b.id === aid)?.bestand ?? 0)
  const diff = pos.filter((p) => Number(p.ist) !== Number(p.soll))
  const wert = diff.reduce((s, p) => s + (Number(p.ist) - Number(p.soll)) * Number(p.artikel?.ek_netto || 0), 0)

  const waehlen = (a) => {
    const schon = pos.find((p) => p.artikel_id === a.id)
    setAkt(a)
    setIst(schon ? zahlFeld(schon.ist) : '')
    setSk((x) => x + 1)
  }
  const speichern = () => run(async () => {
    const n = zahlLesen(ist)
    if (n === null || n < 0) throw new Error('Gezählte Menge eingeben')
    const schon = pos.find((p) => p.artikel_id === akt.id)
    // Buchbestand frisch lesen: Seit dem Öffnen der Seite oder seit der ersten Zählung kann etwas verbaut worden sein
    const buch = await bestandJetzt(akt.id)
    if (schon && Number(schon.soll) !== buch && !(await dialog.confirm(`Seit der ersten Zählung hat sich der Buchbestand geändert: ${num(schon.soll)} → ${num(buch)} ${akt.einheit}. Liegen jetzt wirklich ${num(n)} ${akt.einheit} im Regal?`, { title: 'Neu gezählt?', ok: 'Ja, neu gezählt' }))) return false
    if (schon) await q(supabase.from('inventur_position').update({ ist: n, soll: buch, gezaehlt_am: new Date().toISOString() }).eq('id', schon.id))
    else await q(supabase.from('inventur_position').insert({ inventur_id: id, artikel_id: akt.id, soll: buch, ist: n }))
    setAkt(null)
    setIst('')
    state.reload()
  }, `${akt?.bezeichnung} gezählt`)
  const buchen = async () => {
    if (!(await dialog.confirm(`${diff.length} Abweichung(en) im Wert von ${eur(wert)} buchen?\nDanach ist die Inventur abgeschlossen.`, { ok: 'Inventur buchen' }))) return false
    run(async () => { await rpc('inventur_buchen', { p_id: id }); state.reload() }, 'Inventur gebucht – Bestände korrigiert')
  }
  const loeschen = (p) => run(async () => { await q(supabase.from('inventur_position').delete().eq('id', p.id)); state.reload() })

  return (
    <Page title={i.bezeichnung} back="/inventur" sub={offen ? 'Zählung läuft' : `gebucht ${datumZeit(i.gebucht_am)} von ${i.gebucht_von}`}
      actions={offen && <><LoeschKnopf art="inventur" id={id} name={`Zählung „${i.bezeichnung}“`} text="Verwerfen" onWeg={() => nav('/inventur')} /><Btn variant="primary" onClick={buchen} disabled={busy || !pos.length}>Inventur buchen</Btn></>}>
      <div className="stats">
        <Stat label="Gezählt" value={pos.length} sub={`von ${bestand.length} Lagerartikeln`} />
        <Stat label="Abweichungen" value={diff.length} color={diff.length ? 'warn' : 'gut'} />
        <Stat label="Wert der Differenz (EK)" value={eur(wert)} color={wert < 0 ? 'warn' : ''} />
      </div>
      {offen && (
        <Card title="Zählen">
          {!akt ? (
            <div className="halle-knoepfe zwei" style={{ alignItems: 'end' }}>
              <Btn className="gross primary" onClick={() => setScan(true)}><Icon name="kamera" /> Scannen</Btn>
              <SearchSelect key={sk} label="oder Artikel suchen" search={sucheArtikel} render={artikelText} onSelect={waehlen} />
            </div>
          ) : (
            <div>
              <div className="zeile-zwischen"><div><b style={{ fontSize: '1.1rem' }}>{akt.bezeichnung}</b><div className="muted">{akt.artikelnr}{akt.lagerplatz && ` · Platz ${akt.lagerplatz}`}</div></div><button className="link" onClick={() => setAkt(null)}>✕</button></div>
              <form data-mehrfach="" onSubmit={(e) => { e.preventDefault(); speichern() }} className="halle-knoepfe zwei" style={{ marginTop: 10, alignItems: 'end' }}>
                <label className="field"><span>Gezählt ({akt.einheit})</span><input className="gross" inputMode="decimal" value={ist} onChange={(e) => setIst(e.target.value)} autoFocus aria-label="Gezählte Menge" /></label>
                <Btn type="submit" className="gross primary" disabled={busy}>✔ Speichern</Btn>
              </form>
              <div className="muted" style={{ fontSize: '.85rem' }}>Buchbestand: {num(soll(akt.id))} {akt.einheit}</div>
            </div>
          )}
        </Card>
      )}
      <Card title="Gezählte Artikel">
        <Table rows={pos} empty="Noch nichts gezählt" cols={[
          { key: 'a', label: 'Artikel', render: (p) => <>{p.artikel?.bezeichnung}<div className="muted" style={{ fontSize: '.8rem' }}>{p.artikel?.artikelnr}{p.artikel?.lagerplatz && ` · ${p.artikel.lagerplatz}`}</div></> },
          { key: 'soll', label: 'Buchbestand', align: 'r', render: (p) => num(p.soll) },
          { key: 'ist', label: 'Gezählt', align: 'r', render: (p) => <b>{num(p.ist)}</b> },
          { key: 'd', label: 'Differenz', align: 'r', render: (p) => { const d = Number(p.ist) - Number(p.soll); return d ? <span style={{ color: d < 0 ? 'var(--rot)' : 'var(--gruen)' }}>{d > 0 ? '+' : ''}{num(d)}</span> : '✔' } },
          { key: 'w', label: 'Wert', align: 'r', render: (p) => eur((Number(p.ist) - Number(p.soll)) * Number(p.artikel?.ek_netto || 0)) },
          { key: 'x', label: '', render: (p) => offen && <span className="actions"><Btn className="small" onClick={() => waehlen({ id: p.artikel_id, ...p.artikel })}>ändern</Btn><Btn className="small danger" onClick={() => loeschen(p)}>✕</Btn></span> },
        ]} />
      </Card>
      {scan && <Scanner titel="Artikel scannen" hinweis="Barcode scannen, dann gezählte Menge eingeben." onClose={() => setScan(false)}
        onCode={(c) => run(async () => { const a = await artikelZuCode(supabase, q, c); if (!a) throw new Error(`Kein Artikel mit Code ${c}`); waehlen(a) })} />}
    </Page>
  )
}
