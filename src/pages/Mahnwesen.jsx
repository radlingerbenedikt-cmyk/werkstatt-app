import { anzahl } from '../lib/offen'
import Basiszins from '../Basiszins'
import { useState } from 'react'
import Icon from '../Icon'
import { useNavigate } from 'react-router-dom'
import { supabase, q } from '../supabase'
import { useFirma } from '../App'
import { AeltereLaden, Badge, Btn, Card, Field, Loading, Modal, Page, Stat, Table, useAction, useLoad } from '../ui'
import { datum, download, eur } from '../lib/format'
import { berechne, mahnText, mahnungPdf, anredeBrief, STUFE } from '../lib/mahnung'
import { rechnungsDaten } from '../lib/rechnungsdaten'
import { pdfBytes as rechnungPdfBytes } from './Rechnungen'
import { NachrichtModal } from '../Annahme'
import { signatur } from '../MailVersand'
import PdfViewer from '../PdfViewer'

const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s) }
const FARBE = { 1: 'gelb', 2: 'orange', 3: 'rot' }

export default function Mahnwesen() {
  const nav = useNavigate()
  const [nurFaellig, setNurFaellig] = useState(true)
  const [offen, setOffen] = useState(null)
  const [tick, setTick] = useState(0)
  const [max, setMax] = useState(50)
  const state = useLoad(async () => {
    const [liste, historie] = await Promise.all([
      q(supabase.from('v_mahnwesen').select('*').order('tage_ueberfaellig', { ascending: false })),
      q(supabase.from('mahnung').select('*, rechnung(rechnungsnr, kunde_snapshot)').order('erstellt_am', { ascending: false }).limit(max)),
    ])
    return { liste, historie }
  }, [tick, max])
  const L = state.data?.liste || []
  const faellig = L.filter((v) => v.naechste_stufe)
  const zeigen = nurFaellig ? faellig : L

  return (
    <Page title="Mahnwesen" sub="Überfällige Rechnungen – Erinnerung, Mahnung, letzte Mahnung">
      <Basiszins />
      <Loading state={state} />
      {state.data && (
        <div className="stats">
          <Stat label="Überfällig" value={eur(L.reduce((s, v) => s + Number(v.offen), 0))} sub={anzahl(L.length, 'Rechnung', 'Rechnungen')} color={L.length ? 'warn' : 'gut'} />
          <Stat label="Jetzt fällig" value={faellig.length} sub={faellig.length ? 'Schreiben erstellen ↓' : 'nichts zu tun'} color={faellig.length ? 'warn' : 'gut'} />
          <Stat label="In Mahnstufe 3" value={L.filter((v) => v.letzte_stufe === 3).length} sub="danach Mahnbescheid/Inkasso" />
        </div>
      )}
      <Card title={nurFaellig ? 'Jetzt fällig' : 'Alle überfälligen'} actions={
        <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={!nurFaellig} onChange={(e) => setNurFaellig(!e.target.checked)} /><span>auch laufende Fristen zeigen</span></label>}>
        <Table rows={state.data ? zeigen : null} empty={nurFaellig ? 'Keine Mahnung fällig 👍' : 'Keine überfälligen Rechnungen'} cols={[
          { key: 'rechnungsnr', label: 'Rechnung', render: (v) => <a href={`#/rechnungen/${v.rechnung_id}`} className="mono">{v.rechnungsnr}</a> },
          { key: 'kunde', label: 'Kunde', render: (v) => <>{v.kunde}{v.kunde_typ === 'gewerbe' && <> <Badge>Gewerbe</Badge></>}</> },
          { key: 'zahlungsziel', label: 'Fällig seit', render: (v) => `${datum(v.zahlungsziel)} (${v.tage_ueberfaellig} T.)` },
          { key: 'offen', label: 'Offen', align: 'r', render: (v) => <b>{eur(v.offen)}</b> },
          { key: 'stufe', label: 'Bisher', render: (v) => v.letzte_stufe ? <Badge color={FARBE[v.letzte_stufe]}>{STUFE[v.letzte_stufe]} {datum(v.letzte_mahnung)}</Badge> : <span className="muted">–</span> },
          { key: 'frist', label: 'Frist', render: (v) => v.letzte_frist ? datum(v.letzte_frist) : '' },
          { key: 'akt', label: '', render: (v) => v.naechste_stufe === 4
            ? <Badge color="rot">Mahnbescheid / Inkasso</Badge>
            : v.naechste_stufe ? <Btn className="small" variant="primary" onClick={() => setOffen(v)}>{STUFE[v.naechste_stufe]} erstellen</Btn>
              : <span className="muted">Frist läuft</span> },
        ]} />
        {L.some((v) => v.naechste_stufe === 4) && (
          <p className="muted" style={{ marginBottom: 0 }}>Nach der letzten Mahnung: gerichtlicher Mahnbescheid online über <b>online-mahnantrag.de</b> (Mahngericht Coburg für Bayern) oder Übergabe an ein Inkassobüro.</p>
        )}
      </Card>
      <Card title="Letzte Schreiben">
        <Table rows={state.data?.historie} empty="Noch keine Mahnungen" onRow={(m) => nav(`/rechnungen/${m.rechnung_id}`)} cols={[
          { key: 'datum', label: 'Datum', render: (m) => datum(m.datum) },
          { key: 'stufe', label: 'Stufe', render: (m) => <Badge color={FARBE[m.stufe]}>{STUFE[m.stufe]}</Badge> },
          { key: 'r', label: 'Rechnung', render: (m) => m.rechnung?.rechnungsnr },
          { key: 'k', label: 'Kunde', render: (m) => m.rechnung?.kunde_snapshot?.anzeigename },
          { key: 'offen', label: 'Offen', align: 'r', render: (m) => eur(m.offen) },
          { key: 'kosten', label: 'Gebühr/Zinsen', align: 'r', render: (m) => eur(Number(m.gebuehr) + Number(m.pauschale) + Number(m.zinsen)) },
          { key: 'frist', label: 'Frist bis', render: (m) => datum(m.frist_bis) },
        ]} />
        <AeltereLaden anzahl={state.data?.historie.length} max={max} setMax={setMax} was="Mahnschreiben" />
      </Card>
      <p className="muted" style={{ fontSize: '.8rem' }}>Hinweis: Verbraucher kommen ohne Hinweis auf der Rechnung erst durch die erste Erinnerung in Verzug – deshalb rechnet die App Zinsen ab dem Datum der Erinnerung (Basiszinssatz in den Einstellungen, ändert sich zum 1.1. und 1.7.). Keine Rechtsberatung.</p>
      {offen && <MahnungModal v={offen} onClose={() => setOffen(null)} onDone={() => setTick((t) => t + 1)} />}
    </Page>
  )
}

function MahnungModal({ v, onClose, onDone }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const stufe = v.naechste_stufe
  const daten = useLoad(async () => {
    const [frueher, r, pos] = await Promise.all([
      q(supabase.from('mahnung').select('*').eq('rechnung_id', v.rechnung_id).order('stufe')),
      q(supabase.from('rechnung').select('*, kunde(*), fahrzeug(*)').eq('id', v.rechnung_id).single()),
      q(supabase.from('rechnungsposition').select('*, artikel(artikelnr)').eq('rechnung_id', v.rechnung_id).order('pos')),
    ])
    return { frueher, r, pos }
  }, [v.rechnung_id])
  const [text, setText] = useState(null)
  const [fertig, setFertig] = useState(null)   // gespeicherte Mahnung
  const [pdf, setPdf] = useState(null)
  const [mail, setMail] = useState(false)

  if (!daten.data) return <Modal title={STUFE[stufe]} onClose={onClose}><Loading state={daten} /></Modal>
  const { frueher, r, pos } = daten.data
  const c = berechne(v, firma, stufe, frueher)
  const K = r.kunde_snapshot || r.kunde
  const F = firma
  const txt = text ?? mahnText(stufe, v, c, firma)

  const pdfErzeugen = (m) => mahnungPdf({ m: { ...m, bisher: c.bisher }, v, K, F, text: txt, anrede: anredeBrief(K) })
  const speichern = () => run(async () => {
    // Die Liste kann länger offen sein: Wer inzwischen gezahlt hat oder schon gemahnt ist, bekommt kein Schreiben
    const [jetzt] = await q(supabase.from('v_mahnwesen').select('offen, naechste_stufe').eq('rechnung_id', v.rechnung_id))
    const grund = !jetzt ? 'Diese Rechnung ist inzwischen bezahlt, storniert oder nicht mehr überfällig.' : jetzt.naechste_stufe !== stufe ? 'Dieses Schreiben hat inzwischen schon jemand erstellt.'
      : Number(jetzt.offen) !== Number(v.offen) ? `Der offene Betrag hat sich geändert: ${eur(v.offen)} → ${eur(jetzt.offen)}.` : ''
    if (grund) { onDone(); throw new Error(`Nicht erstellt. ${grund} Bitte das Fenster schließen und in der Liste neu ansehen.`) }
    const m = await q(supabase.from('mahnung').insert({
      rechnung_id: v.rechnung_id, stufe, offen: v.offen, gebuehr: c.gebuehr, zinsen: c.zinsen, zinssatz: c.zinssatz, pauschale: c.pauschale, frist_bis: c.frist_bis, text: txt,
    }).select().single())
    setFertig(m)
    onDone()
  }, `${STUFE[stufe]} gespeichert`)

  const rechnungsPdf = async () => rechnungPdfBytes(r, rechnungsDaten(r, pos.map((p) => ({ ...p, artikelnr: p.artikel?.artikelnr })), { firma, kunde: r.kunde, fahrzeug: r.fahrzeug }))
  const dateiname = `${STUFE[stufe].replace(/\s/g, '_')}_${v.rechnungsnr}.pdf`

  return (
    <Modal title={`${STUFE[stufe]} – ${v.rechnungsnr}`} onClose={onClose} wide footer={fertig
      ? <><Btn onClick={() => run(async () => setPdf(await pdfErzeugen(fertig)))}><Icon name="rechnung" /> PDF ansehen</Btn><Btn onClick={() => setMail(true)} variant="primary"><Icon name="mail" /> Per E-Mail senden</Btn><Btn onClick={onClose}>Fertig</Btn></>
      : <><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>{STUFE[stufe]} erstellen</Btn></>}>
      {fertig && <div className="info">✔ Gespeichert. Jetzt als PDF ausdrucken oder per E-Mail schicken (Rechnung hängt mit dran).</div>}
      <div className="stats">
        <Stat label="Offen" value={eur(v.offen)} sub={`seit ${v.tage_ueberfaellig} Tagen fällig`} />
        <Stat label="Gebühren" value={eur(c.gebuehr + c.pauschale + c.bisher)} sub={c.pauschale ? 'inkl. 40 € Pauschale (Gewerbe)' : c.bisher ? `davon ${eur(c.bisher)} bisher` : stufe === 1 ? 'Erinnerung kostenlos' : ''} />
        <Stat label="Zinsen" value={eur(c.zinsen)} sub={c.zinsen ? `${String(c.zinssatz).replace('.', ',')} % für ${c.verzugTage} Tage` : stufe === 1 ? 'ab Verzug' : ''} />
        <Stat label="Gesamt" value={eur(c.gesamt)} sub={`Frist bis ${datum(c.frist_bis)}`} color="warn" />
      </div>
      <Field label="Text (änderbar)" wide><textarea rows={12} value={txt} onChange={(e) => setText(e.target.value)} disabled={!!fertig} /></Field>
      {pdf && <PdfViewer bytes={pdf} titel={`${STUFE[stufe]} ${v.rechnungsnr}`} onClose={() => setPdf(null)} onSave={() => download(pdf, dateiname, 'application/pdf')} />}
      {mail && <NachrichtModal titel={`${STUFE[stufe]} senden`} kunde={r.kunde} art="mahnung" rechnungId={v.rechnung_id} an={v.email || r.kunde?.email || ''} onClose={() => setMail(false)}
        betreff={`${STUFE[stufe]}: Rechnung ${v.rechnungsnr}`}
        text={`${anredeBrief(K)}\n\nanbei erhalten Sie unsere ${STUFE[stufe].toLowerCase()} zur Rechnung ${v.rechnungsnr}. Die Rechnung hängen wir noch einmal an.\n\nZu zahlen: ${eur(c.gesamt)} bis ${datum(c.frist_bis)}.\n\n${signatur(firma)}`}
        anhaenge={async () => [
          { dateiname, base64: b64(await pdfErzeugen(fertig)), typ: 'application/pdf' },
          { dateiname: `${v.rechnungsnr}.pdf`, base64: b64(await rechnungsPdf()), typ: 'application/pdf' },
        ]} />}
    </Modal>
  )
}
