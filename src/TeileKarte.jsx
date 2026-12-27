import { dateiLesen } from './lib/dateilesen'
import { useMemo, useState } from 'react'
import { darf } from './lib/rechte'
import { supabase, q, rpc, demoMode } from './supabase'
import { Badge, Btn, Card, Field, Loading, Modal, Table, useAction, useDialog, useLoad } from './ui'
import { eur, num } from './lib/format'
import { kiLesen, verkleinern } from './lib/bild'
import { SPALTEN, warenkorbAusBeleg, warenkorbLesen, warenkorbPositionen } from './lib/warenkorb'

const STATUS = { entwurf: ['Entwurf', 'grau'], bestellt: ['bestellt', 'blau'], geliefert: ['geliefert', 'gruen'], storniert: ['storniert', 'rot'] }
const BEISPIEL = 'Artikel-Nr.\tHersteller\tBezeichnung\tMenge\tEK netto\tGesamt\nGH-20417\tMusterbrems\tBremsscheibe vorn belüftet\t2\t38,90\t77,80\nGH-20433\tMusterbrems\tBremsbelagsatz vorn\t1\t31,50\t31,50\nGH-77102\tMusterfilter\tInnenraumfilter Aktivkohle\t1\t9,80\t9,80'

/** Teile zum Auftrag: im Shop suchen, Warenkorb übernehmen, vorhandene Positionen bestellen, Stand sehen */
export default function TeileKarte({ auftrag, positionen, gesperrt, onChange }) {
  const [run, busy] = useAction()
  const [offen, setOffen] = useState(null)
  const fin = auftrag.fahrzeug?.fin
  const state = useLoad(async () => {
    const [lieferanten, bestellungen] = await Promise.all([
      q(supabase.from('lieferant').select('id, name, shop_url').eq('aktiv', true).order('name')),
      q(supabase.from('bestellung').select('id, nr, status, lieferant(name), bestellposition(id, menge, ek_netto)').eq('auftrag_id', auftrag.id).order('erstellt_am')),
    ])
    return { lieferanten, bestellungen }
  }, [auftrag.id, positionen])
  const { lieferanten = [], bestellungen = [] } = state.data || {}
  const statusZu = new Map(bestellungen.flatMap((b) => b.bestellposition.map((p) => [p.id, b.status])))
  const bestellbar = positionen.filter((p) => Number(p.menge) > 0 && p.artikel_id && !p.wareneingang_position_id && (!p.bestellposition_id || statusZu.get(p.bestellposition_id) === 'storniert'))
  const shops = lieferanten.filter((l) => l.shop_url)
  const fertig = () => { setOffen(null); onChange() }

  return (
    <Card title="Teile bestellen" actions={!gesperrt && <>
      <Btn onClick={() => setOffen('bestellen')} disabled={busy || !bestellbar.length}>Positionen bestellen</Btn>
      <Btn variant="primary" onClick={() => setOffen('korb')} disabled={busy || !state.data}>Warenkorb übernehmen</Btn>
    </>}>
      <Loading state={state} />
      {!gesperrt && state.data && (
        <div className="actions" style={{ marginBottom: 10 }}>
          {shops.map((l) => <a key={l.id} className="btn small" href={l.shop_url} target="_blank" rel="noopener noreferrer">{l.name} öffnen ↗</a>)}
          {fin && <Btn className="small" onClick={() => run(() => navigator.clipboard.writeText(fin), 'Fahrgestellnummer kopiert')}>Fahrgestellnummer kopieren</Btn>}
          {!shops.length && darf('einkauf') && <span className="muted">Shop-Adresse beim <a href="#/lieferanten">Lieferanten</a> eintragen, dann öffnet er sich von hier.</span>}
        </div>
      )}
      {bestellungen.length ? <Table rows={bestellungen} cols={[
        { key: 'nr', label: 'Bestellung', render: (b) => <a href={`#/bestellungen/${b.id}`}>{b.nr}</a> },
        { key: 'l', label: 'Lieferant', render: (b) => b.lieferant?.name },
        { key: 'da', label: 'Geliefert', render: (b) => { const ids = new Set(b.bestellposition.map((p) => p.id)); const zu = positionen.filter((p) => ids.has(p.bestellposition_id)); return `${zu.filter((p) => p.wareneingang_position_id).length} von ${zu.length}` } },
        { key: 'w', label: 'Wert netto', align: 'r', render: (b) => eur(b.bestellposition.reduce((s, p) => s + Number(p.menge) * Number(p.ek_netto || 0), 0)) },
        { key: 's', label: 'Status', render: (b) => <Badge color={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge> },
      ]} /> : state.data && <p className="muted" style={{ margin: 0 }}>Noch nichts für diesen Auftrag bestellt.</p>}
      {offen === 'korb' && <WarenkorbModal auftrag={auftrag} lieferanten={lieferanten} onClose={() => setOffen(null)} onDone={fertig} />}
      {offen === 'bestellen' && <BestellModal auftrag={auftrag} lieferanten={lieferanten} positionen={bestellbar} onClose={() => setOffen(null)} onDone={fertig} />}
    </Card>
  )
}

const alsDataUrl = (datei) => new Promise((ok, fehler) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => fehler(new Error('Datei konnte nicht gelesen werden')); r.readAsDataURL(datei) })

function LieferantWahl({ lieferanten, wert, setWert }) {
  return <Field label="Lieferant *"><select value={wert} onChange={(e) => setWert(e.target.value)}><option value="">– wählen –</option>{lieferanten.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>
}

function WarenkorbModal({ auftrag, lieferanten, onClose, onDone }) {
  const [run, busy] = useAction()
  const dialog = useDialog()
  const [ref] = useState(() => crypto.randomUUID())   // derselbe Warenkorb zählt nur einmal
  const [lieferant, setLieferant] = useState('')
  const [text, setText] = useState('')
  const [tab, setTab] = useState(null)
  const [sp, setSp] = useState({})
  const [aus, setAus] = useState({})
  const [bestellt, setBestellt] = useState(null)
  const pos = useMemo(() => (tab ? warenkorbPositionen(tab, sp) : []), [tab, sp])
  const abgleich = useLoad(async () => (lieferant && pos.length ? rpc('warenkorb_abgleich', { p_lieferant: lieferant, p_positionen: pos.map(({ bestellnr, herstellernr, ean, hersteller }) => ({ bestellnr, herstellernr, ean, hersteller })) }) : null), [lieferant, pos])
  const erkannt = lieferant && abgleich.data ? new Map(abgleich.data.map((x) => [x.nr - 1, x])) : null
  const gewaehlt = pos.filter((p, i) => !aus[i] && !p.fehler)

  const lesen = (quelle) => run(async () => {
    let t
    if (typeof quelle === 'string') t = warenkorbLesen(quelle)
    else if (quelle.type.startsWith('image/')) t = { ...warenkorbAusBeleg(await kiLesen(undefined, await verkleinern(quelle, 2200, 0.85))), ki: true }
    else if (quelle.type === 'application/pdf') t = (await dateiLesen(quelle, 'beleg')) && { ...warenkorbAusBeleg(await kiLesen(undefined, await alsDataUrl(quelle))), ki: true }
    else t = warenkorbLesen(await dateiLesen(quelle, 'tabelle'))
    if (t.zeilen.length > 200) throw new Error('Mehr als 200 Zeilen – das ist eher eine Preisliste. Die gehört unter Artikel → Preisliste.')
    setTab(t); setSp(t.sp); setAus({})
  })
  const uebernehmen = () => run(async () => {
    if (!lieferant) throw new Error('Bitte den Lieferanten wählen')
    if (bestellt == null) throw new Error('Bitte angeben, ob du im Shop schon bestellt hast')
    const warn = gewaehlt.filter((p) => p.warnung).length
    if (warn && !(await dialog.confirm(`${warn} Position(en) haben einen Hinweis zum Preis. Trotzdem übernehmen?`, { ok: 'Übernehmen' }))) return false
    await rpc('warenkorb_uebernehmen', { p_ref: ref, p_auftrag: auftrag.id, p_lieferant: lieferant, p_bestellt: bestellt, p_positionen: gewaehlt.map(({ fehler: _f, warnung: _w, ...p }) => p) })
    onDone()
  })

  return (
    <Modal title="Warenkorb übernehmen" onClose={onClose} wide footer={<>
      <Btn onClick={tab ? () => setTab(null) : onClose}>{tab ? 'Zurück' : 'Abbrechen'}</Btn>
      {tab ? <Btn variant="primary" onClick={uebernehmen} disabled={busy || !gewaehlt.length}>{gewaehlt.length} {gewaehlt.length === 1 ? 'Position' : 'Positionen'} übernehmen</Btn>
        : <Btn variant="primary" onClick={() => lesen(text)} disabled={busy || !text.trim()}>Weiter</Btn>}
    </>}>
      {!tab ? <>
        <p className="muted" style={{ marginTop: 0 }}>Im Shop die Tabelle des Warenkorbs markieren, kopieren und hier einfügen. Oder eine Datei wählen: CSV, PDF oder ein Bildschirmfoto des Warenkorbs.</p>
        <Field label="Warenkorb" wide><textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} autoFocus /></Field>
        <div className="actions" style={{ marginTop: 10 }}>
          <input type="file" accept=".csv,.txt,text/csv,application/pdf,image/*" aria-label="Warenkorb-Datei" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) lesen(f) }} />
          {demoMode && <Btn className="small" onClick={() => setText(BEISPIEL)}>Beispiel einfügen</Btn>}
        </div>
      </> : <>
        <div className="form">
          <LieferantWahl lieferanten={lieferanten} wert={lieferant} setWert={setLieferant} />
          <Field label="Im Shop schon bestellt? *"><select value={bestellt == null ? '' : String(bestellt)} onChange={(e) => setBestellt(e.target.value === '' ? null : e.target.value === 'true')}>
            <option value="">– wählen –</option><option value="true">Ja, ist bestellt</option><option value="false">Nein, nur als Entwurf anlegen</option></select></Field>
        </div>
        {tab.ki && <div className="hinweis" style={{ marginTop: 12 }}>Automatisch ausgelesen. Bitte Mengen und Preise mit dem Warenkorb vergleichen.</div>}
        <details open={pos.some((p) => p.fehler)} style={{ margin: '12px 0' }}>
          <summary>Spalten prüfen</summary>
          <div className="form" style={{ marginTop: 8 }}>
            {SPALTEN.map((s) => <Field key={s.key} label={s.label}><select value={sp[s.key] ?? -1} onChange={(e) => setSp({ ...sp, [s.key]: Number(e.target.value) })}>
              <option value={-1}>– keine –</option>{tab.kopf.map((k, i) => <option key={i} value={i}>{k || `Spalte ${i + 1}`}</option>)}</select></Field>)}
          </div>
        </details>
        <Table rows={pos.map((p, i) => ({ ...p, id: i }))} cols={[
          { key: 'x', label: '', render: (p) => <input type="checkbox" disabled={!!p.fehler} checked={!aus[p.id] && !p.fehler} onChange={(e) => setAus({ ...aus, [p.id]: !e.target.checked })} aria-label={`${p.bezeichnung} übernehmen`} /> },
          { key: 'b', label: 'Teil', render: (p) => <><b>{p.bezeichnung || '–'}</b><div className="muted">{[p.hersteller, p.bestellnr || p.herstellernr].filter(Boolean).join(' · ')}</div>{erkannt && !p.fehler && <div className="muted">{erkannt.has(p.id) ? `→ Artikel ${erkannt.get(p.id).artikelnr} · ${erkannt.get(p.id).bezeichnung}` : '→ wird neu angelegt'}</div>}{(p.fehler || p.warnung) && <Badge color={p.fehler ? 'rot' : 'orange'}>{p.fehler || p.warnung}</Badge>}</> },
          { key: 'm', label: 'Menge', align: 'r', render: (p) => (p.menge == null ? '–' : num(p.menge)) },
          { key: 'e', label: 'EK netto', align: 'r', render: (p) => (p.ek_netto == null ? '–' : eur(p.ek_netto)) },
          { key: 's', label: 'Summe', align: 'r', render: (p) => (p.fehler ? '–' : eur(p.menge * p.ek_netto)) },
        ]} foot={<tr><td colSpan={4}>Summe EK netto</td><td className="r">{eur(gewaehlt.reduce((s, p) => s + p.menge * p.ek_netto, 0))}</td></tr>} />
        <p className="muted" style={{ marginBottom: 0 }}>Die Preise müssen netto sein. Der Verkaufspreis kommt aus deinem Artikelstamm oder deinem Aufschlag. Unbekannte Teile werden als Artikel angelegt.</p>
      </>}
    </Modal>
  )
}

function BestellModal({ auftrag, lieferanten, positionen, onClose, onDone }) {
  const [run, busy] = useAction()
  const [lieferant, setLieferant] = useState('')
  const [an, setAn] = useState({})
  const ids = positionen.filter((p) => an[p.id]).map((p) => p.id)
  const anlegen = () => run(async () => {
    if (!lieferant) throw new Error('Bitte den Lieferanten wählen')
    const id = await rpc('auftrag_teile_bestellen', { p_auftrag: auftrag.id, p_lieferant: lieferant, p_positionen: ids })
    onDone()
    window.location.hash = `#/bestellungen/${id}`
  }, 'Bestellung als Entwurf angelegt')
  return (
    <Modal title="Positionen bestellen" onClose={onClose} footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={anlegen} disabled={busy || !ids.length}>Bestellung anlegen</Btn></>}>
      <div className="form"><LieferantWahl lieferanten={lieferanten} wert={lieferant} setWert={setLieferant} /></div>
      <Table rows={positionen} cols={[
        { key: 'x', label: '', render: (p) => <input type="checkbox" checked={!!an[p.id]} onChange={(e) => setAn({ ...an, [p.id]: e.target.checked })} aria-label={`${p.bezeichnung} bestellen`} /> },
        { key: 'bezeichnung', label: 'Position' },
        { key: 'menge', label: 'Menge', align: 'r', render: (p) => `${num(p.menge)} ${p.einheit}` },
        { key: 'ek', label: 'EK netto', align: 'r', render: (p) => eur(p.ek_netto) },
      ]} />
    </Modal>
  )
}
