import { feldSpeichern, preisFeld, zahlFeld, zahlLesen } from '../lib/zahl'
import Icon from '../Icon'
import { ausleseFehler } from '../lib/auslesen'
import { belegZahl, pruefeBelegZeilen } from "../lib/belegpruefung.js"
import Rechnungspruefung from "./Rechnungspruefung"
import SkontoWaechter from '../SkontoWaechter'
import Scanner, { artikelZuCode } from '../Scanner'
import PdfViewer from '../PdfViewer'
import { alsDatei } from './Posteingang'
import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase, q, rpc, demoMode } from '../supabase'
import { useFirma } from '../App'
import ERechnungImport from '../ERechnungImport'
import { dateiLesen } from '../lib/dateilesen'
import { leseERechnungDatei, parseERechnung } from '../lib/erechnung-import'
import { AeltereLaden, Badge, Btn, Card, Field, In, Loading, Modal, Page, SearchSelect, Sel, Table, useAction, useDialog, useForm, useLoad, useToast } from '../ui'
import { useAendern } from '../useAendern'
import Selbst from '../Selbst'
import { clean, datum, eur, isoDatum, num, pick, sha256Hex } from '../lib/format'
import { artikelText, sucheArtikel } from '../lib/daten'
import { ArtikelForm } from './Artikel'
import { passt } from '../lib/suchtext'

export default function Wareneingaenge() {
  const nav = useNavigate()
  const { firma } = useFirma()
  const [neu, setNeu] = useState(false)
  const [importDaten, setImportDaten] = useState(null)
  const [run, busy] = useAction()
  const dateiRef = useRef()
  const importieren = (datei) => run(async () => setImportDaten(await leseERechnungDatei(datei)))
  const beispiel = () => run(async () => {
    const { beispielERechnung } = await import('../demo/beispiel-erechnung.js')
    const xml = beispielERechnung(firma?.name)
    setImportDaten({ ...parseERechnung(xml), xml, quelle: 'Beispiel-E-Rechnung (Demo)' })
  })
  const [max, setMax] = useState(200)
  const state = useLoad(() => q(supabase.from('wareneingang')
    .select('*, lieferant(name), wareneingang_position(menge, ek_netto)')
    .order('erstellt_am', { ascending: false }).limit(max)), [max])
  return (
    <Page title="Wareneingang" sub="Lieferscheine erfassen und ins Lager buchen"
      actions={<>
        {demoMode && <Btn onClick={beispiel} disabled={busy}>Beispiel-E-Rechnung testen</Btn>}
        <Btn onClick={() => dateiRef.current?.click()} disabled={busy}>E-Rechnung importieren</Btn>
        <input ref={dateiRef} type="file" accept=".xml,.pdf,.txt,application/xml,text/xml,application/pdf" hidden
          onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) importieren(f) }} />
        <Btn variant="primary" onClick={() => setNeu(true)}>+ Neuer Wareneingang</Btn>
      </>}>
      <SkontoWaechter kompakt />
      <Card>
        <Loading state={state} />
        <Table rows={state.data} empty="Noch kein Wareneingang. Lieferschein von Hand mit „+ Neuer Wareneingang“ erfassen oder die E-Rechnung des Lieferanten importieren." onRow={(w) => nav(`/wareneingang/${w.id}`)} cols={[
          { key: 'nummer', handy: 'l3', label: 'Nr.', render: (w) => w.nummer || <Badge color="gelb">Entwurf</Badge> },
          { key: 'datum', handy: 'r2', label: 'Datum', render: (w) => datum(w.datum) },
          { key: 'lieferant', handy: 'l1', label: 'Lieferant', render: (w) => w.lieferant?.name },
          { key: 'lieferschein_nr', handy: 'l2', label: 'Beleg', render: (w) => <>{w.lieferschein_nr || w.rechnung_lieferant_nr}{w.beleg_format && <> <Badge color="blau">E-Rechnung</Badge></>}</> },
          { key: 'pos', handy: 'weg', label: 'Pos.', align: 'r', render: (w) => w.wareneingang_position.length },
          { key: 'summe', handy: 'r1', label: 'Summe EK', align: 'r', render: (w) => eur(w.wareneingang_position.reduce((s, p) => s + p.menge * p.ek_netto, 0)) },
        ]} />
        <AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Wareneingänge" />
      </Card>
      {neu && <NeuModal onClose={() => setNeu(false)} onSaved={(w) => nav(`/wareneingang/${w.id}`)} />}
      {importDaten && <ERechnungImport daten={importDaten} onClose={() => setImportDaten(null)} onSaved={(w) => nav(`/wareneingang/${w.id}`)} />}
      <p className="muted">E-Rechnungen von Lieferanten (XRechnung als XML oder ZUGFeRD/Factur-X als PDF) werden mit allen Positionen eingelesen und den Artikeln zugeordnet. Seit 2025 musst du E-Rechnungen empfangen können.</p>
    </Page>
  )
}

function NeuModal({ onClose, onSaved }) {
  const [f, set] = useForm({ datum: isoDatum() })
  const lieferanten = useLoad(() => q(supabase.from('lieferant').select('id, name').eq('aktiv', true).order('name')))
  const [run, busy] = useAction()
  const anlegen = () => run(async () => {
    if (!f.datum) throw new Error('Bitte das Datum eintragen.')
    const w = await q(supabase.from('wareneingang').insert(clean(pick(f, ['lieferant_id', 'lieferschein_nr', 'datum']))).select().single())
    onSaved(w)
  })
  return (
    <Modal title="Neuer Wareneingang" onClose={onClose}
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={anlegen} disabled={busy}>Anlegen</Btn></>}>
      <div className="form">
        <Sel f={f} set={set} k="lieferant_id" label="Lieferant" leer="—" options={(lieferanten.data || []).map((l) => ({ value: l.id, label: l.name }))} />
        <In f={f} set={set} k="lieferschein_nr" label="Lieferschein-Nr." />
        <In f={f} set={set} k="datum" label="Datum" type="date" />
      </div>
    </Modal>
  )
}

export function WareneingangDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const dialog = useDialog(), toast = useToast()
  const [run, busy] = useAction()
  const aendern = useAendern()
  const [neuArtikel, setNeuArtikel] = useState(null)
  const [scan, setScan] = useState(false)
  const [postPdf, setPostPdf] = useState(null)
  const [vorschlag, setVorschlag] = useState(null)
  const [zeigeXml, setZeigeXml] = useState(false)
  const [zuordnen, setZuordnen] = useState(null)
  const state = useLoad(async () => {
    const [w, pos, lief, post, offeneAuftraege] = await Promise.all([
      q(supabase.from('wareneingang').select('*, lieferant(name, skonto_prozent, skonto_tage)').eq('id', id).single()),
      q(supabase.from('wareneingang_position').select('*, artikel(artikelnr, bezeichnung, einheit)').eq('wareneingang_id', id).order('pos')),
      q(supabase.from('lieferant').select('id, name').eq('aktiv', true).order('name')),
      q(supabase.from('posteingang').select('id, dateiname, absender, empfangen_am').eq('wareneingang_id', id)).catch(() => []),
      q(supabase.from('auftrag').select('id, auftragsnr, status, kundenwunsch, termin, fahrzeug(kennzeichen, marke, modell), kunde(anzeigename)')
        .in('status', ['angenommen', 'in_arbeit', 'fertig']).order('erstellt_am', { ascending: false }).limit(1000)),
    ])
    const zuordnungen = pos.length ? await q(supabase.from('auftragsposition')
      .select('id, menge, auftrag_id, wareneingang_position_id, auftrag(auftragsnr, status)')
      .in('wareneingang_position_id', pos.map((p) => p.id))) : []
    return { w, pos, lief, post, offeneAuftraege, zuordnungen }
  }, [id])

  if (!state.data) return <Page title="Wareneingang"><Loading state={state} /></Page>
  const { w, pos, lief, post, offeneAuftraege, zuordnungen } = state.data
  const auftragName = (aid, nr) => { const a = offeneAuftraege.find((x) => x.id === aid); return a ? (a.fahrzeug?.kennzeichen || a.auftragsnr) : nr }
  const zuVon = (p) => zuordnungen.filter((z) => z.wareneingang_position_id === p.id)
  const rest = (p) => Number(p.menge) - zuVon(p).reduce((s, z) => s + Number(z.menge), 0)
  const zuordnungLoesen = (z) => run(async () => {
    await rpc('zuordnung_loesen', { p_auftragsposition: z.id })
    state.reload()
  }, 'Zuordnung entfernt')
  const postBeleg = async (p) => {
    const voll = await q(supabase.from('posteingang').select('*').eq('id', p.id).single())
    return alsDatei(voll)
  }
  const offen = w.status === 'entwurf'
  const summe = pos.reduce((s, p) => s + p.menge * p.ek_netto, 0)

  const kopfSpeichern = (feld, wert, vorher) => run(async () => {
    const gut = await aendern('wareneingang', { [feld]: (feld === 'skonto_prozent' ? zahlLesen(wert) : wert) || null }, undefined, vorher === undefined ? w : { ...w, [feld]: vorher })
    state.reload()
    return !!gut
  })

  const artikelHinzu = (a) => run(async () => {
    const da = await q(supabase.from('wareneingang_position').select('id, pos, artikel_id, menge').eq('wareneingang_id', id))
    const gleich = da.find((p) => p.artikel_id === a.id)
    if (gleich) await rpc('menge_plus', { p_tabelle: 'wareneingang_position', p_id: gleich.id })
    else await q(supabase.from('wareneingang_position').insert({ wareneingang_id: id, pos: da.length ? Math.max(...da.map((p) => p.pos)) + 1 : 1, artikel_id: a.id, menge: 1, ek_netto: a.ek_netto }))
    state.reload()
  })
  const gescannt = (code) => run(async () => {
    const a = await artikelZuCode(supabase, q, code)
    if (a) return artikelHinzu(a)
    setScan(false)
    setNeuArtikel({ ean: /^\d{8,14}$/.test(code) ? code : null, herstellernr: /^\d{8,14}$/.test(code) ? null : code })
    throw new Error(`Code ${code} unbekannt – bitte Artikel anlegen (EAN ist schon eingetragen).`)
  })

  const posAendern = (p, feld, wert) => run(async () => {
    const v = zahlLesen(wert) ?? 0
    if (feld === 'menge' && !(v > 0)) throw new Error('Die Menge muss größer als 0 sein. Zum Entfernen die Position löschen.')
    if (feld === 'ek_netto' && v < 0 && Number(p.ek_netto) >= 0) throw new Error('Der Einkaufspreis kann nicht negativ sein.')
    const gut = await aendern('wareneingang_position', { [feld]: v }, undefined, p)
    state.reload()
    return !!gut
  })

  const posLoeschen = (p) => run(async () => {
    await q(supabase.from('wareneingang_position').delete().eq('id', p.id))
    state.reload()
  })

  const buchen = async () => {
    if (!(await dialog.confirm(`Wareneingang mit ${pos.length === 1 ? 'einer Position' : `${pos.length} Positionen`} ins Lager buchen?\nDanach ist er nicht mehr änderbar.`, { ok: 'Buchen' }))) return false
    run(async () => { await rpc('wareneingang_buchen', { p_id: id }); state.reload() }, 'Wareneingang gebucht – Bestand aktualisiert')
  }

  const loeschen = async () => {
    if (!(await dialog.confirm('Entwurf löschen?', { ok: 'Löschen', danger: true }))) return false
    run(async () => { await q(supabase.from('wareneingang').delete().eq('id', id)); nav('/wareneingang') }, 'Entwurf gelöscht')
  }

  const pdfAuslesen = (datei) => run(async () => {
    if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(datei.type) || datei.size > 10 * 1024 * 1024) throw new Error("Nur PDF, JPEG, PNG oder WebP bis 10 MB")
    const bytes = await dateiLesen(datei, 'beleg')
    // Beleg ablegen (nur mit Supabase Storage möglich)
    let abgelegt = false
    try {
      const hash = await sha256Hex(bytes)
      const endung = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[datei.type] || 'pdf'
      const pfad = `wareneingang/${id}-${hash.slice(0, 12)}.${endung}`
      const { error } = await supabase.storage.from('belege').upload(pfad, datei, { contentType: datei.type, upsert: false })
      if (!error || /exists|duplicate/i.test(error.message)) {   // liegt schon da: derselbe Beleg, noch einmal ausgelesen
        await q(supabase.from('wareneingang').update({ beleg_pfad: pfad, beleg_sha256: hash }).eq('id', id)); abgelegt = true
      }
    } catch { /* Storage nicht verfügbar – Auslesen trotzdem fortsetzen */ }
    if (!abgelegt) toast.err('Der Beleg wird ausgelesen, ließ sich aber nicht ablegen. Bitte das Original selbst aufheben.')
    let bin = ''
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    const { data, error } = await supabase.functions.invoke('lieferschein-lesen', {
      body: { datei_base64: btoa(bin), media_type: datei.type || 'application/pdf' },
    })
    const grund = await ausleseFehler(error, data)
    if (grund) throw new Error(grund)
    if (!Array.isArray(data?.positionen) || data.positionen.length > 200 || !data.positionen.length || data.positionen.some(p => !p || typeof p !== "object" || Array.isArray(p))) throw new Error('Keine Positionen erkannt')
    setVorschlag(data)
  })

  return (
    <Page title={w.nummer || 'Wareneingang (Entwurf)'} back="/wareneingang"
      sub={offen ? 'Entwurf – Bestand wird erst beim Buchen verändert' : `Gebucht am ${datum(w.gebucht_am)} von ${w.gebucht_von}`}
      actions={offen && <>
        <Btn variant="danger" onClick={loeschen} disabled={busy}>Entwurf löschen</Btn>
        <Btn variant="primary" onClick={buchen} disabled={busy || !pos.length}>Ins Lager buchen</Btn>
      </>}>
      <Card title="Lieferschein">
        <div className="form">
          <Field label="Lieferant">
            <select value={w.lieferant_id || ''} disabled={!offen} onChange={(e) => kopfSpeichern('lieferant_id', e.target.value)}>
              <option value="">—</option>
              {lief.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
          <Field label="Lieferschein-Nr."><Selbst key={`lieferschein_nr${w.id}`} wert={w.lieferschein_nr || ''} disabled={!offen} speichern={(t, alt) => kopfSpeichern('lieferschein_nr', t, alt)} /></Field>
          <Field label="Rechnungs-Nr. Lieferant"><Selbst key={`rechnung_lieferant_nr${w.id}`} wert={w.rechnung_lieferant_nr || ''} disabled={!offen} speichern={(t, alt) => kopfSpeichern('rechnung_lieferant_nr', t, alt)} /></Field>
          <Field label="Datum"><Selbst type="date" key={`datum${w.id}`} wert={w.datum || ''} disabled={!offen} speichern={(t, alt) => kopfSpeichern('datum', t, alt)} /></Field>
        </div>
        {w.beleg_pfad && <p className="muted" style={{ marginBottom: 0 }}>Beleg abgelegt: <span className="mono">{w.beleg_pfad}</span></p>}
      </Card>

      {post.length > 0 && !w.beleg_xml && (
        <Card title="Beleg aus dem Posteingang">
          {post.map((p) => (
            <div key={p.id} className="freigabe-zeile">
              <div style={{ flex: 1 }}><b>{p.dateiname}</b><div className="muted" style={{ fontSize: '.85rem' }}>{p.absender} · {datum(p.empfangen_am)}</div></div>
              <div className="actions">
                <Btn className="small" onClick={() => run(async () => setPostPdf(new Uint8Array(await (await postBeleg(p)).arrayBuffer())))}>Ansehen</Btn>
                {offen && <Btn className="small" variant="primary" disabled={busy} onClick={() => run(async () => pdfAuslesen(await postBeleg(p)))}>Per KI auslesen</Btn>}
              </div>
            </div>
          ))}
        </Card>
      )}
      {postPdf && <PdfViewer bytes={postPdf} titel="Beleg" onClose={() => setPostPdf(null)} />}

      {(w.beleg_brutto != null || w.rechnung_lieferant_nr || w.status === 'gebucht') && (
        <Card title="Zahlung & Skonto">
          {w.beleg_brutto == null && <div className="hinweis">Ohne Rechnungsbetrag fehlt diese Rechnung in der Bank und im Skonto-Wächter.</div>}
          <div className="form">
            {!w.beleg_xml && (w.beleg_brutto == null || w.status !== 'gebucht') && <Field label="Rechnungsbetrag brutto (€)" hint={summe > 0 ? `Positionen: ${eur(summe)} netto, mit 19 % USt ${eur(summe * 1.19)}` : ''}>
              <input key={w.beleg_brutto} defaultValue={preisFeld(w.beleg_brutto)} inputMode="decimal" aria-label="Rechnungsbetrag brutto" onBlur={(e) => feldSpeichern(e, w.beleg_brutto, (t) => kopfSpeichern('beleg_brutto', t))} />
            </Field>}
            <Field label="Skonto (%)" hint={w.lieferant?.skonto_prozent ? `Lieferant: ${String(w.lieferant.skonto_prozent).replace('.', ',')} % in ${w.lieferant.skonto_tage} Tagen` : 'leer = Vorgabe des Lieferanten'}>
              <input defaultValue={zahlFeld(w.skonto_prozent)} inputMode="decimal" aria-label="Skonto Prozent" onBlur={(e) => feldSpeichern(e, w.skonto_prozent, (t) => kopfSpeichern('skonto_prozent', t))} />
            </Field>
            <Field label="Skonto bis"><Selbst type="date" key={`skonto_bis${w.id}`} wert={w.skonto_bis || ''} aria-label="Skonto bis" speichern={(t, alt) => kopfSpeichern('skonto_bis', t, alt)} /></Field>
            {w.beleg_brutto != null && (w.skonto_prozent || w.lieferant?.skonto_prozent) && (
              <Field label="Mit Skonto überweisen"><div style={{ paddingTop: 8 }}><b>{eur(Number(w.beleg_brutto) * (1 - Number(w.skonto_prozent || w.lieferant.skonto_prozent) / 100))}</b> statt {eur(w.beleg_brutto)}</div></Field>
            )}
          </div>
        </Card>
      )}

      {w.beleg_xml && (
        <Card title="E-Rechnung des Lieferanten" actions={<Btn className="small" onClick={() => setZeigeXml(true)}>Original-XML ansehen</Btn>}>
          <div className="stats" style={{ marginBottom: 0 }}>
            <div className="stat"><div className="stat-label">Rechnung</div><div className="stat-value" style={{ fontSize: '1.1rem' }}>{w.rechnung_lieferant_nr}</div><div className="stat-sub">{w.beleg_format === 'CII' ? 'XRechnung/ZUGFeRD (CII)' : 'XRechnung (UBL)'}</div></div>
            <div className="stat"><div className="stat-label">Netto laut Rechnung</div><div className="stat-value" style={{ fontSize: '1.1rem' }}>{eur(w.beleg_netto)}</div>
              <div className="stat-sub" style={{ color: Math.abs(summe - Number(w.beleg_netto)) > 0.02 ? 'var(--rot)' : 'var(--gruen)' }}>
                {Math.abs(summe - Number(w.beleg_netto)) > 0.02 ? `Positionen: ${eur(summe)} – Abweichung ${eur(summe - Number(w.beleg_netto))}` : '✔ stimmt mit Positionen überein'}
              </div></div>
            <div className="stat"><div className="stat-label">Brutto</div><div className="stat-value" style={{ fontSize: '1.1rem' }}>{eur(w.beleg_brutto)}</div><div className="stat-sub">USt {eur(w.beleg_ust)}</div></div>
            <div className="stat"><div className="stat-label">Fällig</div><div className="stat-value" style={{ fontSize: '1.1rem' }}>{datum(w.faellig_am)}</div></div>
          </div>
        </Card>
      )}

      {offen && (
        <Card title="Positionen erfassen">
          <div className="form">
            <SearchSelect label="Artikel hinzufügen" placeholder="Artikel suchen (Name, Nr., EAN) …" search={sucheArtikel}
              render={artikelText} onSelect={artikelHinzu} />
            <div className="field"><span>&nbsp;</span><div className="actions"><Btn onClick={() => setScan(true)}><Icon name="kamera" /> Scannen</Btn><Btn onClick={() => setNeuArtikel({})}>+ Neuer Artikel</Btn></div></div>
            <Field label="Lieferschein-PDF / Foto auslesen (Claude)">
              <input type="file" accept="application/pdf,image/*" disabled={busy}
                onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) pdfAuslesen(f) }} />
            </Field>
          </div>
        </Card>
      )}

      <Rechnungspruefung key={w.id} w={w} pos={pos} />
      <Card title="Positionen">
        <Table rows={pos} empty="Noch keine Positionen" cols={[
          { key: 'pos', label: 'Pos.' },
          { key: 'nr', label: 'Artikel-Nr.', render: (p) => <span className="mono">{p.artikel.artikelnr}</span> },
          { key: 'bez', label: 'Bezeichnung', render: (p) => p.artikel.bezeichnung },
          { key: 'menge', label: 'Menge', align: 'r', render: (p) => offen
            ? <input defaultValue={zahlFeld(p.menge)} key={`${p.id}-m-${p.menge}`} aria-label={`Menge ${p.pos}`} style={{ width: 80, textAlign: 'right' }} onBlur={(e) => feldSpeichern(e, p.menge, (t) => posAendern(p, 'menge', t))} />
            : `${num(p.menge)} ${p.artikel.einheit}` },
          { key: 'ek', label: 'EK netto', align: 'r', render: (p) => offen
            ? <input defaultValue={preisFeld(p.ek_netto)} key={`${p.id}-e-${p.ek_netto}`} style={{ width: 100, textAlign: 'right' }} onBlur={(e) => feldSpeichern(e, p.ek_netto, (t) => posAendern(p, 'ek_netto', t))} />
            : eur(p.ek_netto) },
          { key: 'sum', label: 'Summe', align: 'r', render: (p) => eur(p.menge * p.ek_netto) },
          { key: 'auftrag', label: 'Für Auftrag', render: (p) => <div className="we-zuordnung">
            {zuVon(p).map((z) => <span key={z.id} className="we-chip">{auftragName(z.auftrag_id, z.auftrag?.auftragsnr)} · {num(z.menge)}
              {['angenommen', 'in_arbeit', 'fertig'].includes(z.auftrag?.status) && <button type="button" className="we-chip-x" disabled={busy} aria-label="Zuordnung entfernen" onClick={() => zuordnungLoesen(z)}>×</button>}</span>)}
            {rest(p) > 0 ? <Btn className="small" onClick={() => setZuordnen(p)} disabled={busy}>→ Auftrag{zuVon(p).length ? ` (${num(rest(p))} übrig)` : ''}</Btn>
              : <Badge color="gruen">komplett verteilt</Badge>}
          </div> },
          { key: 'x', label: '', align: 'r', render: (p) => offen && <Btn className="small danger" onClick={() => posLoeschen(p)}>✕</Btn> },
        ]} foot={<tr><td colSpan={5} className="r">Summe EK netto</td><td className="r">{eur(summe)}</td><td /></tr>} />
      </Card>

      {zeigeXml && (
        <Modal title={`Original-E-Rechnung ${w.rechnung_lieferant_nr}`} onClose={() => setZeigeXml(false)} wide>
          <pre className="mono" style={{ maxHeight: 460, overflow: 'auto', background: 'var(--surface-2)', color: 'var(--text)', padding: 12, borderRadius: 6, fontSize: '.75rem', margin: 0 }}>{w.beleg_xml}</pre>
        </Modal>
      )}
      {scan && <Scanner titel="Wareneingang scannen" hinweis="Jede Packung scannen – gleiche Artikel werden hochgezählt." bleibOffen onClose={() => setScan(false)} onCode={gescannt} />}
      {neuArtikel && <ArtikelForm vorgabe={neuArtikel} onClose={() => setNeuArtikel(null)} onSaved={(a) => artikelHinzu(a)} />}
      {zuordnen && <ZuordnenModal position={zuordnen} rest={rest(zuordnen)} auftraege={offeneAuftraege} onClose={() => setZuordnen(null)} onSaved={() => { setZuordnen(null); state.reload() }} />}
      {vorschlag && <VorschlagModal daten={vorschlag} wareneingangId={id} onClose={() => setVorschlag(null)} onSaved={state.reload} />}
    </Page>
  )
}

/** Eine Lieferschein-Position (ganz oder teilweise) einem offenen Auftrag zuordnen */
function ZuordnenModal({ position, rest, auftraege, onClose, onSaved }) {
  const [menge, setMenge] = useState(String(rest).replace('.', ','))
  const [suche, setSuche] = useState('')
  const [run, busy] = useAction()
  const liste = auftraege.filter((a) => passt(suche, [a.fahrzeug?.kennzeichen, a.kunde?.anzeigename, a.auftragsnr, a.kundenwunsch]))
  const waehlen = (a) => run(async () => {
    const m = zahlLesen(menge)
    if (!(m > 0)) throw new Error('Menge eintragen')
    if (m > rest) throw new Error(`Nur noch ${num(rest)} übrig`)
    await rpc('wareneingang_zuordnen', { p_position: position.id, p_auftrag: a.id, p_menge: m })
    onSaved()
  }, `${position.artikel.bezeichnung} → ${a.fahrzeug?.kennzeichen || a.auftragsnr}`)
  return (
    <Modal title={`${position.artikel.bezeichnung} zuordnen`} onClose={onClose} footer={<Btn onClick={onClose}>Abbrechen</Btn>}>
      <div className="form" style={{ marginBottom: 12 }}>
        <Field label={`Menge (noch ${num(rest)} ${position.artikel.einheit || ''} frei)`}><input inputMode="decimal" value={menge} onChange={(e) => setMenge(e.target.value)} /></Field>
        <Field label="Auftrag suchen"><input data-ohne-frage="" value={suche} placeholder="Kennzeichen, Kunde …" onChange={(e) => setSuche(e.target.value)} /></Field>
      </div>
      {!liste.length && <div className="leer muted">Kein offener Auftrag gefunden.</div>}
      <div className="we-auftraege">{liste.map((a) => <button type="button" key={a.id} className="we-auftrag" disabled={busy} onClick={() => waehlen(a)}>
        <strong>{a.fahrzeug?.kennzeichen || a.auftragsnr}</strong>
        <span>{a.kunde?.anzeigename}{a.fahrzeug?.marke ? ` · ${a.fahrzeug.marke} ${a.fahrzeug.modell || ''}` : ''}</span>
        <span className="muted">{a.kundenwunsch || a.auftragsnr}</span>
      </button>)}</div>
      <p className="muted" style={{ marginBottom: 0 }}>Landet als Position im Auftrag (Verkaufspreis wie gewohnt, EK vom Lieferschein). Rest kannst du danach einem anderen Auftrag geben.</p>
    </Modal>
  )
}

/** Ergebnis der KI-Auslesung prüfen, Artikel zuordnen oder neu anlegen */
function VorschlagModal({ daten, wareneingangId, onClose, onSaved }) {
  const [zeilen, setZeilen] = useState(null)
  const [run, busy] = useAction()

  useLoad(async () => {
    const z = await Promise.all(daten.positionen.map(async (p) => {
      const kandidaten = [p.herstellernr, p.ean, p.artikelnr].filter(Boolean)
      let treffer = null
      for (const k of kandidaten) {
        const v = `"${String(k).replace(/"/g, '')}"`
        const r = await q(supabase.from('artikel').select('*').or(`herstellernr.eq.${v},ean.eq.${v},artikelnr.eq.${v}`).limit(1))
        if (r.length) { treffer = r[0]; break }
      }
      return { ...p, id: crypto.randomUUID(), artikel: treffer, uebernehmen: false }
    }))
    setZeilen(z)
  }, [])

  const upd = (i, feld, wert) => setZeilen((z) => z.map((x, j) => (j === i ? { ...x, [feld]: wert } : x)))

  const pruefung = pruefeBelegZeilen(zeilen)
  const uebernehmen = () => run(async () => {
    if (!pruefung.gueltig) throw new Error("Bitte ausgewählte Positionen prüfen")
    // Die Kennungen stehen seit dem Öffnen fest: Kam beim ersten Versuch nur die Antwort nicht an, stehen die Zeilen schon da
    const da = await q(supabase.from('wareneingang_position').select('id, pos').eq('wareneingang_id', wareneingangId))
    const schon = new Set(da.map((x) => x.id))
    let pos = da.length ? Math.max(...da.map((x) => x.pos)) + 1 : 1
    const neu = []
    for (const [i, z] of zeilen.entries()) {
      if (!z.uebernehmen) continue
      let artikel = z.artikel
      if (!artikel) {
        const nr = z.herstellernr || z.artikelnr || z.ean || `NEU-${Date.now().toString(36)}-${pos}`
        artikel = await q(supabase.from('artikel').insert({
          artikelnr: nr, bezeichnung: z.bezeichnung || nr, herstellernr: z.herstellernr || null, ean: z.ean || null,
          einheit: z.einheit || 'Stk', kategorie: /^l(iter)?$/i.test(z.einheit || '') ? 'oel' : 'teil', ek_netto: belegZahl(z.ek_netto),
        }).select().single())
        upd(i, 'artikel', artikel)   // zweiter Versuch nach einem Abbruch: nicht noch einmal anlegen
      }
      if (schon.has(z.id)) { await q(supabase.from('wareneingang_position').update({ artikel_id: artikel.id, menge: belegZahl(z.menge), ek_netto: belegZahl(z.ek_netto) }).eq('id', z.id)); continue }
      neu.push({ id: z.id, wareneingang_id: wareneingangId, pos: pos++, artikel_id: artikel.id, menge: belegZahl(z.menge), ek_netto: belegZahl(z.ek_netto) })
    }
    if (neu.length) await q(supabase.from('wareneingang_position').insert(neu))   // alle auf einmal: ganz oder gar nicht
    const kopf = {}
    if (daten.lieferschein_nr) kopf.lieferschein_nr = daten.lieferschein_nr
    if (daten.datum) kopf.datum = daten.datum
    if (Object.keys(kopf).length) await q(supabase.from('wareneingang').update(kopf).eq('id', wareneingangId))
    onSaved()
    onClose()
  }, 'Positionen übernommen – bitte prüfen und dann buchen')

  return (
    <Modal title="Ausgelesene Positionen prüfen" onClose={onClose} wide
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={uebernehmen} disabled={busy || !pruefung.gueltig}>Übernehmen</Btn></>}>
      <p>KI-Vorschlag: Originalbeleg prüfen und jede gewünschte Position ausdrücklich auswählen. Auswahl netto: {eur(pruefung.netto)} · Fehler: {pruefung.fehler}</p>
      {daten.lieferant && <p>Lieferant laut Beleg: <b>{daten.lieferant}</b> · Lieferschein {daten.lieferschein_nr || '–'} · {datum(daten.datum)}</p>}
      {!zeilen ? <div className="laden">Ordne Artikel zu …</div> : (
        <Table rows={zeilen} cols={[
          { key: 'u', label: '', render: (z) => <input type="checkbox" aria-label={`${z.bezeichnung || 'Position'} übernehmen`} checked={z.uebernehmen} onChange={(e) => upd(zeilen.indexOf(z), 'uebernehmen', e.target.checked)} style={{ width: 18 }} /> },
          { key: 'bezeichnung', label: 'Laut Beleg', render: (z) => <>{z.bezeichnung}<div className="muted mono">{z.herstellernr || z.artikelnr || z.ean}</div></> },
          { key: 'a', label: 'Artikel', render: (z) => z.artikel ? <Badge color="gruen">{z.artikel.artikelnr}</Badge> : <Badge color="orange">wird neu angelegt</Badge> },
          { key: 'menge', label: 'Menge', align: 'r', render: (z) => <input value={z.menge ?? ''} style={{ width: 70, textAlign: 'right' }} onChange={(e) => upd(zeilen.indexOf(z), 'menge', e.target.value)} /> },
          { key: 'ek', label: 'EK netto', align: 'r', render: (z) => <input value={z.ek_netto ?? ''} style={{ width: 90, textAlign: 'right' }} onChange={(e) => upd(zeilen.indexOf(z), 'ek_netto', e.target.value)} /> },
        ]} />
      )}
    </Modal>
  )
}
