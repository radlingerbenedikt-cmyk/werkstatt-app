import { ausleseFehler } from '../lib/auslesen'
import Icon from '../Icon'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q, rpc, demoMode } from '../supabase'
import { useFirma } from '../App'
import { AeltereLaden, Badge, Btn, Card, Loading, Modal, Page, Table, useAction, useLoad } from '../ui'
import { neuesAktualisieren } from '../lib/neues'
import { datumZeit } from '../lib/format'
import { leseERechnungDatei } from '../lib/erechnung-import'
import ERechnungImport from '../ERechnungImport'
import PdfViewer from '../PdfViewer'
import SmartOffice from "./SmartOffice"

const bytesAus = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
export const alsDatei = (p) => new File([bytesAus(p.inhalt_base64)], p.dateiname, { type: p.mime_typ || (/\.xml$/i.test(p.dateiname) ? 'application/xml' : 'application/pdf') })

import { einordnen } from '../../supabase/functions/postfach-abrufen/einordnen.js'

export default function Posteingang() {
  const nav = useNavigate()
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [abrufbericht, setAbrufbericht] = useState(null)
  const [suche, setSuche] = useState('')
  const [alle, setAlle] = useState(false)
  const [max, setMax] = useState(200)
  const neuLaden = () => { state.reload(); neuesAktualisieren().catch(() => {}) }   // Zahl im Menü sofort anpassen
  const [importDaten, setImportDaten] = useState(null)
  const [ansicht, setAnsicht] = useState(null)
  const state = useLoad(() => {
    let s = supabase.from('posteingang').select('id, absender, betreff, empfangen_am, dateiname, mime_typ, groesse, sha256, status, wareneingang_id, notiz').order('empfangen_am', { ascending: false }).limit(max)
    if (!alle) s = s.eq('status', 'neu')
    return q(s)
  }, [alle, max])

  const laden = async (p) => q(supabase.from('posteingang').select('*').eq('id', p.id).single())
  const abrufen = () => run(async () => {
    if (demoMode) throw new Error('Das Postfach-Abrufen braucht Supabase. In der Demo: „Beispiel-Mail simulieren“.')
    const { data, error } = await supabase.functions.invoke('postfach-abrufen', { body: {} })
    if (error || data?.error) {
      let m = data?.error
      try { m = m || (await error.context.json()).error } catch { /* */ }
      throw new Error(m || 'Postfach-Funktion nicht erreichbar – ist „postfach-abrufen“ eingerichtet?')
    }
    setAbrufbericht(data)
    neuLaden()
    return data
  })
  const simulieren = () => run(async () => {
    const { beispielERechnung } = await import('../demo/beispiel-erechnung.js')
    const xml = beispielERechnung(firma?.name)
    const b = new TextEncoder().encode(xml)
    let bin = ''
    for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000))
    await q(supabase.from('posteingang').insert({
      nachricht_id: `demo-${Date.now()}@teilehandel.example`, absender: 'Teilegroßhandel Beispiel <rechnung@teilehandel.example>',
      betreff: 'Ihre Rechnung', dateiname: 'rechnung.xml', mime_typ: 'application/xml', inhalt_base64: btoa(bin), groesse: b.length,
    }))
    neuLaden()
  }, 'Beispiel-Mail ist angekommen')

  // Alle neuen PDF-Belege jetzt auslesen (Rechnung/Lieferschein, FIN) und einordnen – wie der automatische Abruf
  const automatisch = () => run(async () => {
    if (demoMode) throw new Error('Das Auslesen per KI braucht Supabase. In der Demo: „Beispiel-Lieferschein mit FIN“.')
    const lesen = async (b) => {
      const { data, error } = await supabase.functions.invoke('lieferschein-lesen', { body: { modus: 'beleg', datei_base64: b.inhalt_base64, media_type: 'application/pdf' } })
      const grund = await ausleseFehler(error, data)
      if (grund) throw new Error(grund)
      return data
    }
    const r = await einordnen({ db: supabase, lesen, max: 20, nochmal: true, zeitMs: Infinity })
    setAbrufbericht((b) => ({ ...(b || {}), einordnen: r }))
    neuLaden()
  })
  // Demo: Lieferschein mit der FIN eines offenen Auftrags → Teil hängt sofort am Auftrag
  const beispielLieferschein = () => run(async () => {
    const offen = await q(supabase.from('auftrag').select('id, fahrzeug(fin, kennzeichen)').in('status', ['angenommen', 'in_arbeit']).limit(50))
    const mitFin = offen.find((a) => a.fahrzeug?.fin?.length === 17)
    const pe = await q(supabase.from('posteingang').insert({
      nachricht_id: `demo-ls-${Date.now()}@teilehandel.example`, absender: 'Teilegroßhandel Beispiel <lieferschein@teilehandel.example>',
      betreff: 'Lieferschein', dateiname: 'lieferschein.pdf', mime_typ: 'application/pdf', inhalt_base64: btoa('%PDF-1.4 Beispiel'), groesse: 17,
    }).select('id').single())
    const r = await rpc('beleg_einlesen', { p_posteingang: pe.id, p_daten: {
      art: 'lieferschein', lieferant: 'Teilegroßhandel Beispiel', nummer: `LS-${String(Date.now()).slice(-6)}`, datum: new Date().toISOString().slice(0, 10),
      positionen: [
        { herstellernr: '34116860912', bezeichnung: 'Bremsscheibe vorne', menge: 2, einheit: 'Stk', ek_netto: 48.9, fin: mitFin?.fahrzeug.fin || null },
        { herstellernr: '34106884509', bezeichnung: 'Bremsbelagsatz vorne', menge: 1, einheit: 'Satz', ek_netto: 39.5, fin: mitFin?.fahrzeug.fin || null },
        { artikelnr: 'WISCH-600', bezeichnung: 'Scheibenwischer 600 mm', menge: 4, einheit: 'Stk', ek_netto: 7.2 },
      ] } })
    setAbrufbericht((b) => ({ ...(b || {}), einordnen: { eingeordnet: 1, zugeordnet: Number(r?.zugeordnet ?? r?.beleg_einlesen?.zugeordnet ?? 0), fehlgeschlagen: 0, kz: mitFin?.fahrzeug.kennzeichen } }))
    neuLaden()
  }, 'Beispiel-Lieferschein eingeordnet')

  const importieren = (p) => run(async () => {
    const voll = await laden(p)
    try {
      const daten = await leseERechnungDatei(alsDatei(voll))
      setImportDaten({ ...daten, quelle: `E-Mail von ${voll.absender || '?'} (${voll.dateiname})`, posteingangId: p.id })
    } catch (e) {
      if (!/keine eingebettete E-Rechnung/.test(e.message)) throw e
      // normales PDF → Wareneingang anlegen, dort per KI auslesen
      // Gleiche Kennung wie die Mail: Ein zweiter Versuch nach einem Abbruch findet den Wareneingang wieder
      const w = (await q(supabase.from('wareneingang').select('id').eq('id', p.id)))[0] || await q(supabase.from('wareneingang').insert({ id: p.id, notiz: `Aus Posteingang: ${voll.dateiname} (${voll.absender || ''})` }).select().single())
      await q(supabase.from('posteingang').update({ status: 'importiert', wareneingang_id: w.id }).eq('id', p.id))
      nav(`/wareneingang/${w.id}`)
    }
  })
  const ignorieren = (p) => run(async () => { await q(supabase.from('posteingang').update({ status: 'ignoriert' }).eq('id', p.id).eq('status', 'neu')).finally(neuLaden) })
  const zeigen = (p) => run(async () => {
    const voll = await laden(p)
    const bytes = bytesAus(voll.inhalt_base64)
    if (/\.xml$/i.test(voll.dateiname) || /xml/.test(voll.mime_typ || '')) setAnsicht({ titel: voll.dateiname, text: new TextDecoder().decode(bytes) })
    else setAnsicht({ titel: voll.dateiname, pdf: bytes })
  })

  return (
    <Page title="Posteingang" sub="Rechnungen, die per E-Mail an dein Rechnungs-Postfach kommen"
      actions={<>
        {demoMode && <Btn onClick={simulieren} disabled={busy}>Beispiel-Mail simulieren</Btn>}
        {demoMode && <Btn onClick={beispielLieferschein} disabled={busy}>Beispiel-Lieferschein mit FIN</Btn>}
        {!demoMode && <Btn onClick={automatisch} disabled={busy}>🤖 Automatisch einordnen</Btn>}
        <Btn onClick={() => nav('/teile-zuordnen')}>Teile zuordnen</Btn>
        <Btn variant="primary" onClick={abrufen} disabled={busy}><Icon name="posteingang" /> Postfach abrufen</Btn>
      </>}>
      <SmartOffice belege={state.data || []} />
      {abrufbericht && <Card title="Letzter Postfachabruf">
        {abrufbericht.mails !== undefined && <p>{abrufbericht.mails ?? 0} Nachrichten · {abrufbericht.anhaenge ?? 0} neue Anhänge · {abrufbericht.doppelt ?? 0} Dubletten · {abrufbericht.ohneAnhang ?? 0} ohne PDF/XML</p>}
        {abrufbericht.einordnen && <p>Automatisch eingeordnet: <b>{abrufbericht.einordnen.eingeordnet ?? 0}</b> Belege · <b>{abrufbericht.einordnen.zugeordnet ?? 0}</b> Teile per Fahrgestellnummer direkt am Auftrag{abrufbericht.einordnen.kz ? ` (${abrufbericht.einordnen.kz})` : ''}{abrufbericht.einordnen.fehlgeschlagen ? ` · ${abrufbericht.einordnen.fehlgeschlagen} nicht lesbar (siehe Notiz)` : ''}{abrufbericht.einordnen.fehler ? ` · Fehler: ${abrufbericht.einordnen.fehler}` : ''} – <a href="#/teile-zuordnen">übrige Teile zuordnen →</a></p>}
        {(abrufbericht.fehler > 0 || abrufbericht.abgelehnt > 0) && <p role="alert">{abrufbericht.fehler ?? 0} Verarbeitungsfehler, {abrufbericht.abgelehnt ?? 0} leere oder zu große Anhänge. Nicht lesbare Nachrichten bleiben ungelesen und bekommen im Postfach einen Stern. Stern entfernen heißt: beim nächsten Abruf nochmal versuchen.</p>}
      </Card>}
      <label className="field"><span>Belege suchen (geladene Liste)</span><input value={suche} onChange={e => setSuche(e.target.value)} placeholder="Absender, Betreff, Dateiname" /></label>
      <Card title={alle ? 'Alle Belege' : 'Neu'} actions={<label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={alle} onChange={(e) => setAlle(e.target.checked)} /><span>auch erledigte</span></label>}>
        <Loading state={state} />
        <Table rows={state.data?.filter(p => [p.absender, p.betreff, p.dateiname].some(v => String(v || '').toLowerCase().includes(suche.trim().toLowerCase())))} empty="Keine neuen Belege 👍" cols={[
          { key: 'empfangen_am', label: 'Eingang', render: (p) => datumZeit(p.empfangen_am) },
          { key: 'absender', label: 'Von', render: (p) => <>{p.absender}<div className="muted" style={{ fontSize: '.8rem' }}>{p.betreff}</div></> },
          { key: 'dateiname', label: 'Anhang', render: (p) => <>{/\.xml$/i.test(p.dateiname) ? <Badge color="blau">E-Rechnung</Badge> : <Badge>PDF</Badge>} {p.dateiname}</> },
          { key: 'status', label: 'Status', render: (p) => <>{p.status === 'neu' ? <Badge color="gelb">neu</Badge> : p.status === 'importiert' ? <a href={`#/wareneingang/${p.wareneingang_id}`}><Badge color="gruen">importiert</Badge></a> : <Badge>ignoriert</Badge>}{p.notiz && <div className="muted" style={{ fontSize: '.78rem', maxWidth: 260 }}>{p.notiz}</div>}</> },
          { key: 'akt', label: '', render: (p) => <span className="actions">
            <Btn className="small" disabled={busy} onClick={() => zeigen(p)}>Ansehen</Btn>
            {p.status === 'neu' && <><Btn className="small" variant="primary" disabled={busy} onClick={() => importieren(p)}>Importieren</Btn><Btn className="small" disabled={busy} onClick={() => ignorieren(p)}>Ignorieren</Btn></>}
          </span> },
        ]} />
        <AeltereLaden anzahl={state.data?.length} max={max} setMax={setMax} was="Belege" />
      </Card>
      <p className="muted" style={{ fontSize: '.85rem' }}>Lass Lieferanten ihre Rechnungen an eine eigene Adresse schicken (z. B. rechnung@deine-firma.de). Die App holt alle PDF- und XML-Anhänge ab; E-Rechnungen werden direkt eingelesen, normale PDFs per KI. Die Original-Anhänge bleiben gespeichert und unveränderbar (GoBD).</p>
      {importDaten && <ERechnungImport daten={importDaten} onClose={() => setImportDaten(null)}
        onSaved={(w) => nav(`/wareneingang/${w.id}`)} />}
      {ansicht?.pdf && <PdfViewer bytes={ansicht.pdf} titel={ansicht.titel} onClose={() => setAnsicht(null)} />}
      {ansicht?.text && <Modal title={ansicht.titel} onClose={() => setAnsicht(null)} wide><pre style={{ whiteSpace: 'pre-wrap', fontSize: '.75rem', maxHeight: '60vh', overflow: 'auto' }}>{ansicht.text}</pre></Modal>}
    </Page>
  )
}
