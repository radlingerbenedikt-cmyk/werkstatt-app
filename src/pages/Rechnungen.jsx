import KundeWahl from '../KundeWahl'
import { useNeu } from '../useNeu'
import { teamText } from '../lib/team'
import { useLive } from '../Fenster'
import { kmLesen, zahlLesen } from '../lib/zahl'
import Icon from '../Icon'
import { rechnungsAngabenFalsch, rechnungsAngabenFehlen } from '../lib/freigabe'
import { offeneListe, stornierbar, stornoText } from '../lib/offen'
import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { supabase, q, rpc, demoMode } from '../supabase'
import { useFirma } from '../App'
import { FahrzeugZelle, WeitereAktionen, AeltereLaden, Badge, Btn, Card, Field, In, Loading, Modal, Page, Stat, Table, useAction, useDialog, useForm, useLoad } from '../ui'
import { useAendern } from '../useAendern'
import Selbst from '../Selbst'
import { kmFragen } from '../rueckfragen'
import PdfViewer from '../PdfViewer'
import AblaufLeiste from '../AblaufLeiste'
import MailModal from '../MailVersand'
import { datum, datumZeit, download, eur, isoDatum, sha256Hex } from '../lib/format'
import { falls } from '../lib/ladefehler'
import { fahrzeugText } from '../lib/daten'
import { rechnungsDaten } from '../lib/rechnungsdaten'
import { AblageHinweis } from '../RechnungsAblage'
import { rechnungFertig } from '../ablage'
import { archivOriginal, archivStatus, archivAblegen } from '../lib/pdf-archiv'
import { xrechnungFehlend, xrechnungXml } from '../lib/xrechnung'
import Positionen from '../Positionen'
import KarteKassieren, { kasseOffen } from '../KarteKassieren'
import Waechter from '../Waechter'
import { fehltAufRechnung, pruefeRechnung } from '../lib/plausi'
import { girocodeFuerRechnung, qrDataUrl } from '../lib/girocode'
import { passt } from '../lib/suchtext'
import { monatsende } from '../lib/monat'
import { zahlstatus } from '../lib/vorgaenge'

export default function Rechnungen() {
  const nav = useNavigate()
  const [params, setParams] = useSearchParams(), neu = !!params.get('neu'), setNeu = (an) => setParams(an ? { neu: '1' } : {}, { replace: !an })
  const [filter, setFilter] = useState('alle')
  const [monat, setMonat] = useState('')
  const [term, setTerm] = useState('')
  const [max, setMax] = useState(500)
  useLive(() => state.reload())
  const state = useLoad(async () => {
    let s = supabase.from('rechnung')
      .select('id, rechnungsnr, typ, status, rechnungsdatum, erstellt_am, zahlungsziel, summe_brutto, summe_netto, storno_von_id, kunde(anzeigename, kundennr), zahlung(betrag)')
      .order('kette_nr', { ascending: false, nullsFirst: true }).limit(max)
    const versandP = falls(q(supabase.from('v_rechnung_versand_letzter').select('rechnung_id, gesendet_am')), [])
    if (monat) {
      s = s.gte('rechnungsdatum', `${monat}-01`).lte('rechnungsdatum', monatsende(monat))
    }
    const [liste, versand] = await Promise.all([q(s), versandP])
    const v = Object.fromEntries(versand.map((x) => [x.rechnung_id, x.gesendet_am]))
    return liste.map((r) => ({ ...r, versendet_am: v[r.id] || null }))
  }, [monat, max])

  const storniert = new Set((state.data || []).filter((r) => r.storno_von_id).map((r) => r.storno_von_id))
  const t = term.trim()
  const rows = (state.data || []).map((r) => ({ ...r, zs: zahlstatus(r, storniert.has(r.id)) }))
    .filter((r) => filter === 'alle' || r.zs.key === filter || (filter === 'offen' && r.zs.key === 'ueberfaellig'))
    .filter((r) => passt(t, [r.rechnungsnr, r.kunde?.anzeigename, r.kunde?.kundennr]))

  const { summe: offenSumme, guthaben } = offeneListe(rows.map((r) => ({ offen: r.zs.offen || -(r.zs.zuviel || 0) })))

  return (
    <Page title="Rechnungen" actions={<Btn variant="primary" onClick={() => setNeu(true)}>+ Neue Rechnung</Btn>}>
      <AblageHinweis />
      <div className="toolbar">
        <select aria-label="Rechnungen filtern" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ minWidth: 150 }}>
          <option value="alle">Alle</option>
          <option value="entwurf">Entwürfe</option>
          <option value="offen">Offen</option>
          <option value="ueberfaellig">Überfällig</option>
          <option value="bezahlt">Bezahlt</option>
          <option value="storno">Stornos</option>
        </select>
        <input type="month" aria-label="Monat" value={monat} onChange={(e) => setMonat(e.target.value)} style={{ minWidth: 0 }} />
        <input placeholder="Nr., Kunde …" value={term} onChange={(e) => setTerm(e.target.value)} />
        {offenSumme > 0 && <span className="muted auswahl-summe">Offen in Auswahl: <b>{eur(offenSumme)}</b></span>}
        {guthaben > 0 && <span className="muted">Guthaben von Kunden: <b>{eur(guthaben)}</b></span>}
      </div>
      <Card>
        <Loading state={state} />
        <Table rows={state.data ? rows : null} empty={t || monat || filter !== 'alle' ? 'Keine Rechnung passt zu dieser Auswahl' : 'Noch keine Rechnungen. Am schnellsten geht es im fertigen Auftrag mit „Rechnung erstellen“, ohne Auftrag oben mit „+ Neue Rechnung“.'} onRow={(r) => nav(`/rechnungen/${r.id}`)} cols={[
          { key: 'rechnungsnr', handy: 'l2', label: 'Nr.', render: (r) => r.rechnungsnr ? <b className="mono">{r.rechnungsnr}</b> : <span className="muted">—</span> },
          { key: 'datum', handy: 'l3', label: 'Datum', render: (r) => datum(r.rechnungsdatum || r.erstellt_am) },
          { key: 'kunde', handy: 'l1', label: 'Kunde', render: (r) => r.kunde?.anzeigename },
          { key: 'status', handy: 'r2', label: 'Status', render: (r) => <><Badge color={r.zs.color}>{r.zs.label}</Badge>{r.versendet_am && <span title={`per E-Mail versendet am ${datumZeit(r.versendet_am)}`}> ✉️</span>}</> },
          { key: 'ziel', handy: 'weg', label: 'Fällig', render: (r) => r.status === 'festgeschrieben' && r.typ === 'rechnung' ? datum(r.zahlungsziel) : '' },
          { key: 'netto', handy: 'weg', label: 'Netto', align: 'r', render: (r) => eur(r.summe_netto) },
          { key: 'brutto', handy: 'r1', label: 'Brutto', align: 'r', render: (r) => <b>{eur(r.summe_brutto)}</b> },
        ]} />
        <AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Rechnungen" />
      </Card>
      {neu && <NeueRechnung onClose={() => setNeu(false)} onSaved={(r) => nav(`/rechnungen/${r.id}`)} />}
    </Page>
  )
}

function NeueRechnung({ onClose, onSaved }) {
  const [kunde, setKunde] = useState(null)
  const [f, set, setF] = useForm({ leistungsdatum: isoDatum(), fahrzeug_id: '' })
  const [run, busy] = useAction(), speichern = useNeu('rechnung')
  const fahrzeuge = useLoad(() => kunde ? q(supabase.from('fahrzeug').select('*').eq('kunde_id', kunde.id).eq('aktiv', true)) : Promise.resolve([]), [kunde?.id])
  const anlegen = () => run(async () => {
    if (!kunde) throw new Error('Kunde wählen')
    const r = await speichern({
      kunde_id: kunde.id, fahrzeug_id: f.fahrzeug_id || null,
      leistungsdatum: f.leistungsdatum || null, leistungszeitraum_bis: f.leistungszeitraum_bis || null,
    })
    onSaved(r)
  })
  return (
    <Modal title="Neue Rechnung (ohne Auftrag)" onClose={onClose}
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={anlegen} disabled={busy}>Entwurf anlegen</Btn></>}>
      <p className="muted" style={{ marginTop: 0 }}>Für Werkstattarbeiten besser über einen Auftrag gehen. Direkt: z. B. Teileverkauf, Sammelrechnung.</p>
      <div className="form">
        <KundeWahl value={kunde} onSelect={(k, auto) => { setKunde(k); setF((x) => ({ ...x, fahrzeug_id: auto?.id || '' })) }} autoFocus />
        <Field label="Fahrzeug">
          <select value={f.fahrzeug_id} onChange={set('fahrzeug_id')} disabled={!kunde}>
            <option value="">—</option>
            {(fahrzeuge.data || []).map((x) => <option key={x.id} value={x.id}>{fahrzeugText(x)}</option>)}
          </select>
        </Field>
        <In f={f} set={set} k="leistungsdatum" label="Leistungsdatum (von)" type="date" />
        <In f={f} set={set} k="leistungszeitraum_bis" label="Leistungszeitraum bis" type="date" hint="Nur bei Zeitraum" />
      </div>
    </Modal>
  )
}

/** PDF erzeugen; bei festgeschriebenen Rechnungen einmalig unveränderbar ablegen */
async function ladeArchivOriginal(r) {
  return archivOriginal(r, ladeBeleg, sha256Hex)
}
async function ladeBeleg(pfad) {
  const { data, error } = await supabase.storage.from('belege').download(pfad)
  if (error || !data) throw new Error('PDF-Archiv: Original nicht abrufbar.')
  return new Uint8Array(await data.arrayBuffer())
}

export async function pdfBytes(r, daten) {
  // Inzwischen abgelegt (anderes Gerät oder abgebrochener Export)? Die Seite kennt vielleicht nur den alten Stand
  if (r.status === 'festgeschrieben' && !r.pdf_pfad && !demoMode) r = { ...r, ...(await q(supabase.from('rechnung').select('pdf_pfad, pdf_sha256').eq('id', r.id).single())) }
  const original = await ladeArchivOriginal(r)
  if (original) return original
  const { rechnungPdf } = await import('../lib/pdf')
  const bytes = await rechnungPdf(daten)
  if (r.status === 'festgeschrieben' && !demoMode) {
    await archivAblegen({
      pfad: `rechnungen/${r.rechnungsdatum.slice(0, 4)}/${r.rechnungsnr}.pdf`, bytes, laden: ladeBeleg, hash: sha256Hex,
      hochladen: async (pfad, b) => !(await supabase.storage.from('belege').upload(pfad, new Blob([b], { type: 'application/pdf' }), { upsert: false })).error,
      vermerken: (werte) => q(supabase.from('rechnung').update(werte).eq('id', r.id)),
    })
  }
  return bytes
}

export function RechnungDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const aendern = useAendern()
  const [zahlung, setZahlung] = useState(false)
  const [karte, setKarte] = useState(() => kasseOffen(id))
  const [vorschau, setVorschau] = useState(null)
  const [xmlText, setXmlText] = useState(null)
  const [mail, setMail] = useState(null)
  const dialog = useDialog()
  const state = useLoad(async () => {
    const r = await q(supabase.from('rechnung').select('*, kunde(*), fahrzeug(*), auftrag(auftragsnr)').eq('id', id).single())
    const [pos, zahlungen, storno, original, versand] = await Promise.all([
      q(supabase.from('rechnungsposition').select('*, artikel(artikelnr, kategorie)').eq('rechnung_id', id).order('pos')),
      q(supabase.from('zahlung').select('*').eq('rechnung_id', id).order('id')),
      q(supabase.from('rechnung').select('id, rechnungsnr').eq('storno_von_id', id).maybeSingle()),
      r.storno_von_id ? q(supabase.from('rechnung').select('id, rechnungsnr, rechnungsdatum').eq('id', r.storno_von_id).single()) : null,
      falls(q(supabase.from('rechnung_versand').select('*').eq('rechnung_id', id).order('gesendet_am', { ascending: false })), []),
    ])
    const zeit = r.auftrag_id && r.status !== 'festgeschrieben'
      ? (await q(supabase.from('v_auftrag_zeit').select('minuten').eq('auftrag_id', r.auftrag_id)).catch(() => []))[0]?.minuten || 0 : 0
    const auftragPos = r.auftrag_id && r.status !== 'festgeschrieben' ? await q(supabase.from('auftragsposition').select('*, artikel(artikelnr, kategorie)').eq('auftrag_id', r.auftrag_id).order('pos')) : []
    return { r, pos, zahlungen, storno, original, versand, zeit, auftragPos }
  }, [id])

  if (!state.data) return <Page title="Rechnung"><Loading state={state} /></Page>
  const { r, pos, zahlungen, storno, original, versand, zeit, auftragPos } = state.data
  const fest = r.status === 'festgeschrieben'
  const daten = rechnungsDaten(r, pos.map((p) => ({ ...p, artikelnr: p.artikel?.artikelnr })),
    { firma, kunde: r.kunde, fahrzeug: r.fahrzeug, original })
  const bezahlt = zahlungen.reduce((s, z) => s + Number(z.betrag), 0)
  const offen = Math.round((daten.brutto - bezahlt) * 100) / 100
  const zuviel = storno ? Math.max(0, Math.round(bezahlt * 100) / 100) : Math.max(0, -offen)   // was der Kunde zurückbekommt
  const titel = r.typ === 'storno' ? 'Stornorechnung' : 'Rechnung'
  const dateiname = r.rechnungsnr || `Entwurf-${r.id.slice(0, 8)}`

  const feld = (k, v, vorher) => run(async () => {
    if (k === 'km_stand' && !(await kmFragen(dialog, r.fahrzeug?.km_stand, kmLesen(v)))) return false
    const gut = await aendern('rechnung', { [k]: k === 'km_stand' ? kmLesen(v) : v === '' ? null : v }, undefined, vorher === undefined ? r : { ...r, [k]: vorher })
    state.reload()
    return !!gut
  })

  const kannWeg = stornierbar(zahlungen)
  const zahlungStornieren = async (z) => {
    const grund = await dialog.prompt(`Zahlung über ${eur(z.betrag)} vom ${datum(z.datum)} stornieren. Beide Buchungen bleiben sichtbar.`, { label: 'Grund', title: 'Zahlung stornieren', ok: 'Stornieren' })
    if (!grund) return false
    run(async () => {
      const jetzt = await q(supabase.from('zahlung').select('id, betrag, bemerkung').eq('rechnung_id', id))
      if (!stornierbar(jetzt).has(z.id)) { state.reload(); throw new Error('Diese Zahlung ist schon storniert.') }
      await q(supabase.from('zahlung').insert({ rechnung_id: id, betrag: -z.betrag, art: z.art, datum: isoDatum(), bemerkung: stornoText(z.id, grund) }))
      state.reload()
    }, 'Zahlung storniert')
  }

  const plausi = fest ? [] : pruefeRechnung({ pos, auftragPos, rechnung: r, kunde: r.kunde, zeitMinuten: zeit, stundensatz: Number(firma?.stundensatz_netto) || null })
  const warnungen = plausi.filter((h) => h.stufe === 'warn')

  const angabenFehlen = fest || r.typ === 'storno' ? [] : rechnungsAngabenFehlen(firma)
  const angabenFalsch = fest || r.typ === 'storno' ? [] : rechnungsAngabenFalsch(firma)
  const festschreiben = async () => {
    if (!pos.length) return run(async () => { throw new Error('Keine Positionen') })
    if (angabenFehlen.length) return run(async () => { throw new Error(`Noch nicht möglich. In den Einstellungen fehlt: ${angabenFehlen.join(', ')}`) })
    if (angabenFalsch.length) return run(async () => { throw new Error(`Noch nicht möglich. In den Einstellungen stimmt nicht: ${angabenFalsch.join(', ')}`) })
    if (r.typ === 'rechnung' && !r.leistungsdatum) return run(async () => { throw new Error('Das Leistungsdatum fehlt. Es ist auf jeder Rechnung Pflicht.') })
    // Während die Rechnung offen war, kann in der Halle etwas dazugekommen sein
    if (r.auftrag_id && r.typ === 'rechnung') {
      const jetzt = await run(() => q(supabase.from('auftragsposition').select('artikel_id, bezeichnung, menge').eq('auftrag_id', r.auftrag_id)))
      if (!jetzt) return false
      const neu = (l) => JSON.stringify(fehltAufRechnung(l, pos))
      if (neu(jetzt) !== neu(auftragPos)) { state.reload(); return run(async () => { throw new Error('Der Auftrag hat sich gerade geändert. Bitte die Hinweise ansehen und dann festschreiben.') }) }
    }
    const plausiText = warnungen.length ? `⚠ Plausi-Wächter: ${warnungen.length} ${warnungen.length === 1 ? 'Auffälligkeit' : 'Auffälligkeiten'}\n${warnungen.map((h) => '• ' + h.text).join('\n')}\n\n` : ''
    if (!await dialog.confirm(`${plausiText}${titel} über ${eur(daten.brutto)} an ${r.kunde.anzeigename} festschreiben?\n\nDanach bekommt sie eine Rechnungsnummer und kann NICHT mehr geändert oder gelöscht werden – Korrektur nur per Storno.`, { ok: warnungen.length ? 'Trotzdem festschreiben' : 'Festschreiben', title: 'Rechnung festschreiben', halten: true })) return false
    run(async () => {
      const neu = await rpc('rechnung_festschreiben', { p_id: id })
      // PDF sofort archivieren
      const fresh = await q(supabase.from('rechnung').select('*').eq('id', id).single())
      const posNeu = await q(supabase.from('rechnungsposition').select('*').eq('rechnung_id', id))
      try { await pdfBytes(fresh, rechnungsDaten(fresh, posNeu, { original })) }
      catch (e) { throw new Error('Rechnung bereits festgeschrieben; PDF-Archivierung fehlgeschlagen: ' + e.message) }
      finally { state.reload(); rechnungFertig() }   // zusätzlich in die eigenen Ordner, wenn eingerichtet
      return neu
    }, 'Rechnung festgeschrieben')
  }

  const pdf = (anzeigen) => run(async () => {
    const bytes = await pdfBytes(r, daten)
    const blob = new Blob([bytes], { type: 'application/pdf' })
    if (anzeigen) setVorschau(bytes)
    else await download(blob, `${dateiname}.pdf`)
    if (fest && !r.pdf_sha256) state.reload()
  })

  const xml = () => run(async () => setXmlText(xrechnungXml(daten)))

  const stornieren = async () => {
    const grund = await dialog.prompt(`Rechnung ${r.rechnungsnr} stornieren.\nEs wird eine Stornorechnung mit negativen Beträgen erzeugt.`, { label: 'Stornogrund', title: 'Stornieren', ok: 'Stornieren', danger: true, halten: true })
    if (!grund) return false
    run(async () => {
      const s = await rpc('rechnung_stornieren', { p_id: id, p_grund: grund })
      nav(`/rechnungen/${s.id}`)
    }, 'Stornorechnung erstellt')
  }

  const loeschen = async () => {
    if (!(await dialog.confirm('Entwurf löschen?', { ok: 'Löschen', danger: true }))) return false
    run(async () => { await q(supabase.from('rechnung').delete().eq('id', id)); nav('/rechnungen') }, 'Entwurf gelöscht')
  }

  const xmlFehlt = fest ? xrechnungFehlend(daten) : []

  return (
    <Page back="/rechnungen"
      title={fest ? `${titel} ${r.rechnungsnr}` : `${titel} – Entwurf`}
      sub={fest
        ? <>{datum(r.rechnungsdatum)} · {r.kunde.anzeigename} · festgeschrieben {datumZeit(r.festgeschrieben_am)} von {teamText(r.festgeschrieben_von)}{r.auftrag && <> · <a href={`#/auftraege/${r.auftrag_id}`}>Auftrag {r.auftrag.auftragsnr}</a></>}</>
        : <>{r.kunde.anzeigename}{r.auftrag && <> · aus <a href={`#/auftraege/${r.auftrag_id}`}>Auftrag {r.auftrag.auftragsnr}</a></>}</>}
      actions={<>
        <Btn onClick={() => pdf(true)} disabled={busy}>{fest ? 'PDF ansehen' : 'Vorschau'}</Btn>
        {fest && <Btn onClick={() => setMail(r.typ === 'storno' ? 'storno' : 'rechnung')} disabled={busy}><Icon name="mail" /> Per E-Mail senden</Btn>}
        {fest && r.typ === 'rechnung' && !storno && offen > 0 && r.zahlungsziel < isoDatum() && <Btn onClick={() => setMail('erinnerung')} disabled={busy}>Zahlungserinnerung</Btn>}
        {fest && <WeitereAktionen>
          <Btn onClick={() => pdf(false)} disabled={busy}>PDF speichern</Btn>
          <Btn onClick={xml} disabled={busy || xmlFehlt.length > 0} title={xmlFehlt.length ? 'Fehlt: ' + xmlFehlt.join(', ') : ''}>E-Rechnung (XML)</Btn>
          {r.typ === 'rechnung' && !storno && <Btn variant="danger" onClick={stornieren} disabled={busy}>Stornieren</Btn>}
        </WeitereAktionen>}
        {fest && r.typ === 'rechnung' && !storno && offen > 0 && <Btn onClick={() => setKarte(true)}>Mit Karte kassieren</Btn>}
        {fest && r.typ === 'rechnung' && !storno && offen > 0 && <Btn variant="primary" onClick={() => setZahlung(offen)}>Zahlung erfassen</Btn>}
        {fest && r.typ === 'rechnung' && zuviel > 0 && <Btn onClick={() => setZahlung(-zuviel)}>Rückzahlung erfassen</Btn>}
        {!fest && <Btn variant="danger" onClick={loeschen} disabled={busy}>Entwurf löschen</Btn>}
        {!fest && <Btn variant="primary" onClick={festschreiben} disabled={busy || !pos.length}>Festschreiben</Btn>}
      </>}>

      {r.auftrag && r.typ === 'rechnung' && !storno && <AblaufLeiste weg={!fest
        ? { stand: 3, text: 'Positionen und Preise prüfen, dann festschreiben.' }
        : offen > 0
          ? { stand: 4, text: versand.some((v) => v.art === 'rechnung') ? 'Die Rechnung ist verschickt. Sobald das Geld da ist, die Zahlung erfassen.' : 'Rechnung verschicken oder ausdrucken. Wird gleich bezahlt, die Zahlung erfassen.' }
          : { stand: 5, text: 'Bezahlt. Hier ist alles erledigt.' }}>
        {fest && offen <= 0 && <a href="#/auftraege">Zu den offenen Aufträgen</a>}
      </AblaufLeiste>}
      {storno && <div className="hinweis">Diese Rechnung wurde storniert durch <a href={`#/rechnungen/${storno.id}`}>{storno.rechnungsnr}</a>.</div>}
      {original && <div className="info">Storno zu <a href={`#/rechnungen/${original.id}`}>{original.rechnungsnr}</a> · Grund: {r.storno_grund}</div>}
      {fest && xmlFehlt.length > 0 && r.kunde.typ === 'gewerbe' && (
        <div className="hinweis">Für eine E-Rechnung (B2B, Pflicht ab 2028) fehlt: {xmlFehlt.join(', ')}. Das kannst du in den Stammdaten nachtragen – die PDF-Rechnung ist davon nicht betroffen.</div>
      )}

      {fest && (
        <div className="stats">
          <Stat label={r.typ === 'storno' ? 'Gutschrift' : 'Rechnungsbetrag'} value={eur(daten.brutto)} sub={`netto ${eur(daten.netto)}`} />
          {r.typ === 'rechnung' && !storno && <Stat label="Bezahlt" value={eur(bezahlt)} color={offen <= 0 ? 'gut' : ''} />}
          {r.typ === 'rechnung' && !storno && <Stat label="Offen" value={eur(Math.max(0, offen))} sub={zuviel ? `Guthaben ${eur(zuviel)}` : `fällig ${datum(r.zahlungsziel)}`}
            color={offen > 0 && r.zahlungsziel < isoDatum() ? 'warn' : ''} />}
        </div>
      )}

      {firma && angabenFalsch.length > 0 && <div className="hinweis">Diese Angaben deiner Werkstatt stimmen nicht: <b>{angabenFalsch.join(', ')}</b>. Erst berichtigen, dann festschreiben. <a href="#/einstellungen?b=firma">Zu den Einstellungen</a></div>}
      {firma && angabenFehlen.length > 0 && <div className="hinweis">Diese Angaben deiner Werkstatt müssen auf jeder Rechnung stehen und fehlen noch: <b>{angabenFehlen.join(', ')}</b>. <a href="#/einstellungen?b=firma">In den Einstellungen eintragen</a>, dann festschreiben.</div>}
      {!fest && plausi.length > 0 && (
        <Card title={`Plausi-Wächter · ${plausi.length} ${plausi.length === 1 ? 'Hinweis' : 'Hinweise'}`}>
          <ul className="plausi">
            {plausi.map((h, i) => <li key={i} className={h.stufe}>{h.stufe === 'warn' ? '⚠' : 'ℹ'} {h.text}</li>)}
          </ul>
        </Card>
      )}
      {!fest && r.typ === 'rechnung' && <Waechter table="rechnungsposition" fk="rechnung_id" parentId={id} kundeId={r.kunde_id} pos={pos} zeitMinuten={Number(zeit)} auftragPos={auftragPos} onChange={state.reload} />}
      {!fest && pos.length > 0 && plausi.length === 0 && <div className="info">✔ Plausi-Wächter: keine Auffälligkeiten.</div>}
      {fest && r.typ === 'rechnung' && !storno && offen > 0 && <GiroCodeKarte daten={daten} offen={offen} />}

      <div className="grid2">
        <Card title="Rechnungsempfänger">
          <dl className="kv">
            <dt>Kunde</dt><dd><a href={`#/kunden/${r.kunde_id}`}>{daten.K.anzeigename}</a> ({daten.K.kundennr})</dd>
            <dt>Adresse</dt><dd>{[daten.K.strasse, [daten.K.plz, daten.K.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ') || <span style={{ color: 'var(--rot)' }}>fehlt</span>}</dd>
            {daten.K.ust_id && <><dt>USt-IdNr.</dt><dd>{daten.K.ust_id}</dd></>}
            {daten.FZ && <><dt>Fahrzeug</dt><dd><FahrzeugZelle f={daten.FZ} /></dd></>}
          </dl>
          {fest && <p className="muted" style={{ marginBottom: 0, fontSize: '.8rem' }}>Daten zum Zeitpunkt des Festschreibens eingefroren.</p>}
        </Card>
        <Card title="Rechnungsdaten">
          {fest ? (
            <dl className="kv">
              <dt>{r.leistungszeitraum_bis ? 'Leistungszeitraum' : 'Leistungsdatum'}</dt>
              <dd>{datum(r.leistungsdatum)}{r.leistungszeitraum_bis && ` – ${datum(r.leistungszeitraum_bis)}`}</dd>
              {r.km_stand && <><dt>km-Stand</dt><dd>{r.km_stand}</dd></>}
              {r.kopftext && <><dt>Kopftext</dt><dd>{r.kopftext}</dd></>}
              {r.fusstext && <><dt>Fußtext</dt><dd>{r.fusstext}</dd></>}
              <dt>Gespeichertes PDF</dt><dd title={r.pdf_pfad || ''}>{archivStatus(r) === 'Metadaten vorhanden – ungeprüft' ? 'vorhanden' : archivStatus(r)} <Btn disabled={busy || archivStatus(r) !== 'Metadaten vorhanden – ungeprüft'} onClick={() => run(async () => { if (!await ladeArchivOriginal(r)) throw new Error('Kein Archivoriginal') }, 'Das gespeicherte PDF ist unverändert')}>Original prüfen</Btn></dd>
              <dt>Echtheit</dt><dd><details><summary>Prüfnummer zeigen</summary><span className="mono" style={{ overflowWrap: 'anywhere' }}>{r.hash}</span></details></dd>
            </dl>
          ) : (
            <div className="form">
              <Field label="Leistungsdatum *"><Selbst type="date" key={`leistungsdatum${r.id}`} wert={r.leistungsdatum || ''} speichern={(t, alt) => feld('leistungsdatum', t, alt)} /></Field>
              <Field label="Zeitraum bis"><Selbst type="date" key={`leistungszeitraum_bis${r.id}`} wert={r.leistungszeitraum_bis || ''} speichern={(t, alt) => feld('leistungszeitraum_bis', t, alt)} /></Field>
              <Field label="km-Stand"><Selbst key={`k${r.id}`} wert={String(r.km_stand ?? '')} inputMode="numeric" speichern={(t, alt) => feld('km_stand', t, alt)} /></Field>
              <Field label="Kopftext" wide><Selbst als="textarea" rows={2} key={`kopftext${r.id}`} wert={r.kopftext || ''} placeholder="Standard: Für die erbrachten Leistungen berechnen wir Ihnen:" speichern={(t, alt) => feld('kopftext', t, alt)} /></Field>
              <Field label="Fußtext" wide><Selbst als="textarea" rows={2} key={`fusstext${r.id}`} wert={r.fusstext || ''} placeholder="z. B. Vielen Dank für Ihren Auftrag!" speichern={(t, alt) => feld('fusstext', t, alt)} /></Field>
            </div>
          )}
        </Card>
      </div>

      <Positionen table="rechnungsposition" fk="rechnung_id" parentId={id} kundeId={r.kunde_id} rows={pos} locked={fest} onChange={state.reload} />

      {fest && r.typ === 'rechnung' && (
        <Card title="Zahlungen">
          <Table rows={zahlungen} empty="Noch keine Zahlung" cols={[
            { key: 'datum', label: 'Datum', render: (z) => datum(z.datum) },
            { key: 'art', label: 'Art', render: (z) => ({ bar: 'Bar', karte: 'Karte', ueberweisung: 'Überweisung', verrechnung: 'Verrechnung' }[z.art]) },
            { key: 'bemerkung', label: 'Bemerkung' },
            { key: 'erstellt_von', label: 'Erfasst von' },
            { key: 'betrag', label: 'Betrag', align: 'r', render: (z) => <b style={{ color: z.betrag < 0 ? 'var(--rot)' : '' }}>{eur(z.betrag)}</b> },
            { key: 'weg', label: '', align: 'r', render: (z) => (kannWeg.has(z.id) ? <Btn className="small" aria-label={`Zahlung über ${eur(z.betrag)} stornieren`} onClick={() => zahlungStornieren(z)} disabled={busy}>Stornieren</Btn> : /^Bank: /.test(z.bemerkung || '') && z.betrag > 0 ? <a href="#/bank">über Bank</a> : null) },
          ]} />
          {zuviel > 0 && <div className="hinweis" style={{ margin: '12px 0 0' }}>{storno ? `Die Rechnung ist storniert, der Kunde hat aber ${eur(zuviel)} bezahlt.` : `Der Kunde hat ${eur(zuviel)} zu viel bezahlt.`} Zurückzahlen und oben „Rückzahlung erfassen“ antippen. War der Betrag nur vertippt, die Zahlung hier stornieren.</div>}
        </Card>
      )}

      {fest && versand.length > 0 && (
        <Card title="E-Mail-Versand">
          <Table rows={versand} cols={[
            { key: 'gesendet_am', label: 'Zeit', render: (v) => datumZeit(v.gesendet_am) },
            { key: 'art', label: 'Art', render: (v) => ({ rechnung: 'Rechnung', storno: 'Stornorechnung', erinnerung: 'Zahlungserinnerung' }[v.art] || v.art) },
            { key: 'empfaenger', label: 'An', render: (v) => <>{v.empfaenger}{v.cc && <span className="muted"> (Kopie: {v.cc})</span>}</> },
            { key: 'anhaenge', label: 'Anhänge', render: (v) => <span className="muted">{(v.anhaenge || []).join(', ')}</span> },
            { key: 'status', label: 'Status', render: (v) => v.status === 'gesendet' ? <Badge color="gruen">gesendet</Badge> : <span title={v.fehler}><Badge color="rot">Fehler</Badge> <span className="muted" style={{ fontSize: '.8rem' }}>{v.fehler?.slice(0, 80)}</span></span> },
            { key: 'gesendet_von', label: 'Von' },
          ]} />
        </Card>
      )}
      {mail && <MailModal art={mail} rechnung={r} daten={daten} offen={offen} pdfBytes={() => pdfBytes(r, daten)}
        onClose={() => setMail(null)} onSent={state.reload} />}
      {vorschau && <PdfViewer bytes={vorschau} titel={fest ? `${titel} ${r.rechnungsnr}` : `${titel} – Entwurf (Vorschau)`}
        onClose={() => setVorschau(null)} onSave={fest ? () => pdf(false) : null} />}
      {xmlText && <XmlModal xml={xmlText} dateiname={`${dateiname}_xrechnung.xml`} onClose={() => setXmlText(null)} />}
      {karte && fest && r.typ === 'rechnung' && !storno && offen > 0 && <KarteKassieren rechnungId={id} nummer={`${r.rechnungsnr} · ${r.kunde.anzeigename}`} offen={offen} brutto={daten.brutto} onClose={() => setKarte(false)} onSaved={state.reload} />}
      {zahlung && <ZahlungModal rechnungId={id} offen={storno ? -zuviel : offen} vorschlag={zahlung} onClose={() => setZahlung(false)} onSaved={state.reload} />}
    </Page>
  )
}

/** QR zum Überweisen – Kunde scannt direkt vom Bildschirm oder Tablet am Tresen */
export function GiroCodeKarte({ daten, offen }) {
  const text = girocodeFuerRechnung(daten, offen)
  const [bild, setBild] = useState(null)
  useEffect(() => { let weg = false; if (text) qrDataUrl(text).then((u) => !weg && setBild(u)); return () => { weg = true } }, [text])
  if (!text) return daten.F?.iban ? null : <div className="hinweis">Für den GiroCode (QR zum Überweisen) fehlt die IBAN in den Einstellungen.</div>
  return (
    <Card title="GiroCode – bezahlen per Banking-App">
      <div className="girocode">
        {bild ? <img src={bild} alt={`GiroCode über ${eur(offen)}`} width="180" height="180" /> : <div style={{ width: 180, height: 180 }} />}
        <div>
          <div style={{ fontSize: '1.4rem', fontWeight: 700 }}>{eur(offen)}</div>
          <div className="muted">an {daten.F.name} · Verwendungszweck {daten.nr}</div>
          <p className="muted" style={{ marginBottom: 0 }}>Kunde scannt den Code mit seiner Banking-App – alles ist ausgefüllt. Steht auch auf der PDF-Rechnung.</p>
        </div>
      </div>
    </Card>
  )
}

function XmlModal({ xml, dateiname, onClose }) {
  const [run, busy] = useAction()
  const kopieren = () => run(async () => { await navigator.clipboard.writeText(xml) }, 'XML kopiert')
  const speichern = () => run(async () => { await download(xml, dateiname, 'application/xml') })
  return (
    <Modal title="E-Rechnung (XRechnung 3.0)" onClose={onClose} wide
      footer={<><Btn onClick={onClose}>Schließen</Btn><Btn onClick={kopieren} disabled={busy}>Kopieren</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Datei speichern</Btn></>}>
      <p className="muted" style={{ marginTop: 0 }}>Diese XML-Datei ist die eigentliche E-Rechnung. Du schickst sie an Geschäftskunden mit, z. B. zusammen mit dem PDF per E-Mail. Sie wird vom offiziellen KoSIT-Prüfprogramm akzeptiert.</p>
      <pre className="mono" style={{ maxHeight: 380, overflow: 'auto', background: 'var(--surface-2)', color: 'var(--text)', padding: 12, borderRadius: 6, fontSize: '.75rem' }}>{xml}</pre>
    </Modal>
  )
}

function ZahlungModal({ rechnungId, offen, vorschlag, onClose, onSaved }) {
  const dialog = useDialog(), zurueck = vorschlag < 0
  const [f, set] = useForm({ betrag: String(vorschlag).replace('.', ','), art: 'ueberweisung', datum: isoDatum() })
  const [run, busy] = useAction()
  const speichern = () => run(async () => {
    const betrag = zahlLesen(f.betrag)
    if (!betrag) throw new Error('Betrag angeben')
    if (!f.datum) throw new Error('Datum angeben')
    if (f.datum > isoDatum()) throw new Error('Das Datum liegt in der Zukunft. Eine Zahlung wird erst erfasst, wenn das Geld da ist.')
    const mehr = Math.round((betrag - Math.max(0, offen)) * 100) / 100
    if (betrag > 0 && mehr > 0 && !(await dialog.confirm(`Offen sind ${eur(Math.max(0, offen))}, du buchst ${eur(betrag)}. Das sind ${eur(mehr)} zu viel.\n\nHat der Kunde wirklich so viel bezahlt, bleibt der Rest als Guthaben stehen, bis du die Rückzahlung erfasst.`, { title: 'Mehr als offen', ok: 'Als Guthaben buchen', abbruch: 'Betrag ändern' }))) return false
    if (betrag < 0 && !zurueck) throw new Error('Eine Rückzahlung geht über „Rückzahlung erfassen“, eine falsche Buchung über „Stornieren“ in der Liste der Zahlungen.')
    await q(supabase.from('zahlung').insert({ rechnung_id: rechnungId, betrag, art: f.art, datum: f.datum, bemerkung: f.bemerkung || null }))
    onSaved()
    onClose()
  }, 'Zahlung erfasst')
  return (
    <Modal title={zurueck ? 'Rückzahlung erfassen' : 'Zahlung erfassen'} onClose={onClose}
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
      <div className="form">
        <In f={f} set={set} k="betrag" label={zurueck ? 'Betrag (€), mit Minus' : 'Betrag (€)'} inputMode="decimal" autoFocus />
        <Field label="Art">
          <select value={f.art} onChange={set('art')}>
            <option value="ueberweisung">Überweisung</option>
            <option value="karte">Karte (EC/Kreditkarte)</option>
            <option value="bar">Bar</option>
            <option value="verrechnung">Verrechnung</option>
          </select>
        </Field>
        <In f={f} set={set} k="datum" label="Datum" type="date" max={isoDatum()} />
        <In f={f} set={set} k="bemerkung" label="Bemerkung" />
      </div>
      {f.art === 'bar' && <div className="hinweis" style={{ marginTop: 12, marginBottom: 0 }}>Barzahlungen gehören zusätzlich ins Kassenbuch. Wird über ein elektronisches Kassensystem kassiert, ist eine TSE Pflicht.</div>}
    </Modal>
  )
}
