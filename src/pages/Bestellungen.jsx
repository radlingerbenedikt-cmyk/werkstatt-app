import { feldSpeichern, zahlFeld, zahlLesen, zahlOder } from '../lib/zahl'
import Icon from '../Icon'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, q, rpc, demoMode } from '../supabase'
import { useFirma } from '../App'
import { AeltereLaden, Badge, Btn, Card, Loading, Page, Table, useAction, useDialog, useLoad } from '../ui'
import { datum, datumZeit, download, eur, num } from '../lib/format'
import { csvExport } from '../lib/csv'
import { mailSenden } from '../MailVersand'
import TeileBedarf from '../TeileBedarf'

const STATUS = { entwurf: ['Entwurf', 'grau'], bestellt: ['bestellt', 'blau'], geliefert: ['geliefert', 'gruen'], storniert: ['storniert', 'rot'] }
const menge = (m) => num(Number(m))

export default function Bestellungen() {
  const [params, setParams] = useSearchParams()
  const reiter = params.get('r') || 'vorschlag'
  return (
    <Page title="Bestellungen" sub="Was muss nachbestellt werden – und was ist unterwegs?">
      <div className="reiter">
        {[['vorschlag', 'Bestellvorschlag'], ['auftraege', 'Für Aufträge'], ['liste', 'Bestellungen']].map(([k, l]) => <button key={k} className={reiter === k ? 'an' : ''} onClick={() => setParams(k === 'vorschlag' ? {} : { r: k })}>{l}</button>)}
      </div>
      {reiter === 'vorschlag' ? <Vorschlag /> : reiter === 'auftraege' ? <TeileBedarf /> : <Liste />}
    </Page>
  )
}

function Vorschlag() {
  const nav = useNavigate()
  const [run, busy] = useAction()
  const [mengen, setMengen] = useState({})
  const [aus, setAus] = useState({})
  const state = useLoad(() => q(supabase.from('v_bestellvorschlag').select('*').order('lieferant').order('bezeichnung')))
  const rows = state.data || []
  const gruppen = Object.values(rows.reduce((m, r) => {
    const k = r.lieferant_id || 'ohne'
    ;(m[k] ||= { id: r.lieferant_id, name: r.lieferant || 'Ohne Lieferant', email: r.lieferant_email, rows: [] }).rows.push(r)
    return m
  }, {}))
  const wert = (r) => Math.max(0, zahlOder(mengen[r.artikel_id] ?? Number(r.vorschlag), 0))

  const anlegen = (g) => run(async () => {
    if (!g.id) throw new Error('Diesen Artikeln ist kein Lieferant zugeordnet – bitte im Artikelstamm eintragen.')
    for (const r of g.rows) if (!aus[r.artikel_id]) if (zahlLesen(mengen[r.artikel_id]) < 0) throw new Error(`${r.bezeichnung}: Die Menge kann nicht negativ sein.`)   // Tippfehler melden statt weglassen
    const pos = g.rows.filter((r) => !aus[r.artikel_id] && wert(r) > 0)
    if (!pos.length) throw new Error('Keine Position ausgewählt')
    const id = await rpc('bestellung_anlegen', { p_lieferant: g.id, p_positionen: pos.map((r) => ({ artikel_id: r.artikel_id, bezeichnung: r.bezeichnung, artikelnr: r.artikelnr, menge: wert(r), einheit: r.einheit, ek_netto: r.ek_netto })) })
    nav(`/bestellungen/${id}`)
  }, 'Bestellung angelegt')

  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>Vorschlag = Mindestbestand + höherer Wert aus offenen Aufträgen und erwartetem Verbrauch der nächsten 4 Wochen − Bestand − offene Bestellungen (auch Entwürfe). Auf ganze Einheiten aufgerundet. Bereits verbaute Teile können den Bedarf erhöhen. Liefertermine werden nicht geprüft.</p>
      <Loading state={state} />
      {state.data && !rows.length && <div className="info">Keine Vorschläge nach den aktuellen Bestellregeln.</div>}
      {gruppen.map((g) => {
        const summe = g.rows.filter((r) => !aus[r.artikel_id]).reduce((s, r) => s + wert(r) * Number(r.ek_netto || 0), 0)
        return (
          <Card key={g.name} title={<>{g.name} <span className="muted" style={{ fontWeight: 400 }}>· {g.rows.length} Artikel · ca. {eur(summe)} netto</span></>}
            actions={<Btn variant="primary" onClick={() => anlegen(g)} disabled={busy || !g.id}>Bestellung anlegen</Btn>}>
            <Table rows={g.rows} cols={[
              { key: 'x', label: '', render: (r) => <label className="kaestchen"><input type="checkbox" checked={!aus[r.artikel_id]} onChange={(e) => setAus({ ...aus, [r.artikel_id]: !e.target.checked })} aria-label={`${r.bezeichnung} bestellen`} /></label> },
              { key: 'bezeichnung', label: 'Artikel', render: (r) => <><b>{r.bezeichnung}</b><div className="muted mono">{r.artikelnr}</div></> },
              { key: 'grund', label: 'Warum', render: (r) => <Badge color={r.grund.startsWith('unter') ? 'rot' : r.grund.startsWith('Saison') ? 'orange' : 'gelb'}>{r.grund}</Badge> },
              { key: 'bestand', label: 'Bestand', align: 'r', render: (r) => <>{menge(r.bestand)}{Number(r.offen_bestellt) > 0 && <div className="muted">+{menge(r.offen_bestellt)} bestellt</div>}</> },
              { key: 'mindestbestand', label: 'Mindest', align: 'r', render: (r) => menge(r.mindestbestand) },
              { key: 'bedarf_4w', label: 'Bedarf 4 Wo.', align: 'r', render: (r) => menge(Math.round(Number(r.bedarf_4w) * 10) / 10) },
              { key: 'bedarf_auftrag', label: 'Aufträge', align: 'r', render: (r) => r.bedarf_auftrag == null ? '–' : menge(r.bedarf_auftrag) },
              { key: 'vorschlag', label: 'Bestellen', align: 'r', render: (r) => <input style={{ width: 80, textAlign: 'right' }} inputMode="decimal" value={mengen[r.artikel_id] ?? zahlFeld(r.vorschlag)} onChange={(e) => setMengen({ ...mengen, [r.artikel_id]: e.target.value })} aria-label={`Menge ${r.bezeichnung}`} /> },
              { key: 'ek', label: 'EK', align: 'r', render: (r) => eur(r.ek_netto) },
            ]} />
            {!g.id && <div className="hinweis" style={{ marginTop: 10, marginBottom: 0 }}>Kein Lieferant hinterlegt – im Artikel eintragen, dann landet er automatisch hier.</div>}
          </Card>
        )
      })}
    </>
  )
}

function Liste() {
  const nav = useNavigate()
  const [max, setMax] = useState(100)
  const state = useLoad(() => q(supabase.from('bestellung').select('*, lieferant(name), bestellposition(menge, ek_netto)').order('erstellt_am', { ascending: false }).limit(max)), [max])
  return (
    <Card>
      <Loading state={state} />
      <Table rows={state.data} onRow={(b) => nav(`/bestellungen/${b.id}`)} empty="Noch keine Bestellungen" cols={[
        { key: 'nr', label: 'Nr.', render: (b) => <b>{b.nr}</b> },
        { key: 'lieferant', label: 'Lieferant', render: (b) => b.lieferant?.name },
        { key: 'erstellt_am', label: 'Angelegt', render: (b) => datum(b.erstellt_am) },
        { key: 'bestellt_am', label: 'Bestellt', render: (b) => (b.bestellt_am ? datum(b.bestellt_am) : '') },
        { key: 'pos', label: 'Pos.', align: 'r', render: (b) => b.bestellposition.length },
        { key: 'wert', label: 'Wert netto', align: 'r', render: (b) => eur(b.bestellposition.reduce((s, p) => s + Number(p.menge) * Number(p.ek_netto || 0), 0)) },
        { key: 'status', label: 'Status', render: (b) => <Badge color={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge> },
      ]} />
      <AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Bestellungen" />
    </Card>
  )
}

export function BestellungDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const dialog = useDialog()
  const state = useLoad(async () => {
    const [b, pos] = await Promise.all([
      q(supabase.from('bestellung').select('*, lieferant(*), auftrag(auftragsnr)').eq('id', id).single()),
      q(supabase.from('bestellposition').select('*').eq('bestellung_id', id).order('bezeichnung')),
    ])
    return { b, pos }
  }, [id])
  if (!state.data) return <Page title="Bestellung" back="/bestellungen?r=liste"><Loading state={state} /></Page>
  const { b, pos } = state.data
  const L = b.lieferant || {}
  const summe = pos.reduce((s, p) => s + Number(p.menge) * Number(p.ek_netto || 0), 0)
  const text = `Hallo,\n\nbitte liefern Sie uns${L.kundennr_bei_lieferant ? ` (Kundennr. ${L.kundennr_bei_lieferant})` : ''}:\n\n${pos.map((p) => `${menge(p.menge)} ${p.einheit}  ${p.bezeichnung}${p.artikelnr ? `  [${p.artikelnr}]` : ''}`).join('\n')}\n\nBestellnummer: ${b.nr}\n\nVielen Dank und viele Grüße\n${firma?.name || ''}${firma?.telefon ? `\nTel. ${firma.telefon}` : ''}`
  const betreff = `Bestellung ${b.nr} – ${firma?.name || ''}`

  const status = (s, extra = {}) => q(supabase.from('bestellung').update({ status: s, ...extra }).eq('id', id))
  const perMail = () => run(async () => {
    if (!L.email) throw new Error('Beim Lieferanten ist keine E-Mail hinterlegt')
    if (!(await dialog.confirm(`Bestellung ${b.nr} an ${L.email} schicken?`, { ok: 'Senden' }))) return false
    // Erst belegen, dann senden: Ein zweites Gerät oder ein zweiter Klick bestellt nicht noch einmal
    const belegt = await q(supabase.from('bestellung').update({ status: 'bestellt', bestellt_am: new Date().toISOString(), gesendet_an: L.email }).eq('id', id).eq('status', 'entwurf').select('id'))
    if (!belegt.length) { state.reload(); throw new Error('Diese Bestellung ist schon verschickt oder storniert.') }
    try { if (!demoMode) await mailSenden({ an: L.email, betreff, text, antwortAn: firma?.email, anhaenge: [] }) }
    catch (e) {
      await status('entwurf', { bestellt_am: null, gesendet_an: null }).catch(() => {})
      state.reload()
      throw new Error(`Nicht bestätigt: ${e.message} Vor einem neuen Versuch im Postfach unter „Gesendet“ nachsehen.`)
    }
    state.reload()
  }, demoMode ? 'Als bestellt markiert (Demo – keine Mail verschickt)' : 'Bestellung verschickt')
  const markieren = (s, msg) => run(async () => {
    if (s === 'storniert' && !(await dialog.confirm('Bestellung stornieren?', { ok: 'Stornieren', danger: true, halten: true }))) return false
    const zeit = new Date().toISOString()
    const da = await q(supabase.from('bestellung').update({ status: s, ...(s === 'bestellt' ? { bestellt_am: zeit } : s === 'geliefert' ? { geliefert_am: zeit } : {}) }).eq('id', id).eq('status', b.status).select('id'))
    if (!da.length) { state.reload(); throw new Error('Ein anderes Gerät war schneller. Die Bestellung wurde neu geladen.') }
    if (s === 'geliefert') nav('/wareneingang')
    else state.reload()
  }, msg)
  const posAendern = (p, eingabe) => run(async () => {
    const m = zahlLesen(eingabe)
    if (m < 0) throw new Error('Die Menge kann nicht negativ sein.')
    if (!m && !(await dialog.confirm(`„${p.bezeichnung}“ aus der Bestellung nehmen?`, { ok: 'Entfernen' }))) return false
    if (!m) await q(supabase.from('bestellposition').delete().eq('id', p.id))
    else await q(supabase.from('bestellposition').update({ menge: m }).eq('id', p.id))
    state.reload()
    return true
  })

  return (
    <Page title={`Bestellung ${b.nr}`} back="/bestellungen?r=liste" sub={<><Badge color={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge> · {L.name}{b.auftrag && <> · für <a href={`#/auftraege/${b.auftrag_id}`}>Auftrag {b.auftrag.auftragsnr}</a></>}{b.bestellt_am ? ` · bestellt ${datumZeit(b.bestellt_am)}` : ''}{b.gesendet_an ? ` an ${b.gesendet_an}` : ''}</>}
      actions={<>
        {b.status === 'entwurf' && <Btn className="danger" onClick={() => markieren('storniert', 'Storniert')}>Verwerfen</Btn>}
        {b.status === 'entwurf' && <Btn variant={L.email ? 'default' : 'primary'} onClick={() => markieren('bestellt', 'Als bestellt markiert')}>Telefonisch bestellt</Btn>}
        {b.status === 'entwurf' && L.email && <Btn variant="primary" onClick={perMail} disabled={busy}><Icon name="mail" /> Per E-Mail bestellen</Btn>}
        {b.status === 'bestellt' && <Btn className="danger" onClick={() => markieren('storniert', 'Storniert')}>Stornieren</Btn>}
        {b.status === 'bestellt' && <Btn variant="primary" onClick={() => markieren('geliefert', 'Geliefert – jetzt Wareneingang buchen')}>Ware ist da → Wareneingang</Btn>}
      </>}>
      {b.status === 'entwurf' && !L.email && <div className="hinweis">Beim Lieferanten ist keine E-Mail-Adresse hinterlegt – Text kopieren oder anrufen, danach „Telefonisch bestellt“. E-Mail unter Lieferanten eintragen, dann geht es künftig mit einem Klick.</div>}
      <div className="grid2">
        <Card title="Positionen">
          <Table rows={pos} cols={[
            { key: 'bezeichnung', label: 'Artikel', render: (p) => <><b>{p.bezeichnung}</b><div className="muted mono">{p.artikelnr}</div></> },
            { key: 'menge', label: 'Menge', align: 'r', render: (p) => b.status === 'entwurf'
              ? <input style={{ width: 80, textAlign: 'right' }} key={p.menge} defaultValue={zahlFeld(p.menge)} inputMode="decimal" onBlur={(e) => feldSpeichern(e, p.menge, (t) => posAendern(p, t))} aria-label={`Menge ${p.bezeichnung}`} />
              : <>{menge(p.menge)} {p.einheit}</> },
            { key: 'ek', label: 'EK', align: 'r', render: (p) => eur(p.ek_netto) },
            { key: 'summe', label: 'Summe', align: 'r', render: (p) => eur(Number(p.menge) * Number(p.ek_netto || 0)) },
          ]} foot={<tr><td colSpan={3}>Summe netto</td><td className="r">{eur(summe)}</td></tr>} />
          {b.status === 'entwurf' && <p className="muted" style={{ marginBottom: 0, fontSize: '.84rem' }}>Menge 0 = Position entfernen.</p>}
        </Card>
        <Card title="Text an den Lieferanten">
          <pre className="mail-text">{text}</pre>
          <div className="actions" style={{ marginTop: 10 }}>
            <Btn className="small" onClick={() => navigator.clipboard?.writeText(text)}>Text kopieren</Btn>
            <Btn className="small" onClick={() => download(new TextEncoder().encode(csvExport(pos.map((p) => ({ Bestellnummer: p.artikelnr || '', Bezeichnung: p.bezeichnung, Menge: Number(p.menge), Einheit: p.einheit })))), `Bestellung_${b.nr}.csv`, 'text/csv')}>CSV für den Shop</Btn>
            {L.email && <a className="btn small" href={`mailto:${L.email}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`}>Im Mailprogramm öffnen</a>}
            {L.telefon && <a className="btn small" href={`tel:${L.telefon}`}><Icon name="telefon" /> {L.telefon}</a>}
          </div>
        </Card>
      </div>
    </Page>
  )
}
