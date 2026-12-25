import { ibanText } from './lib/eingabe'
import { useState } from 'react'
import Icon from './Icon'
import { supabase, q, demoMode } from './supabase'
import { useFirma } from './App'
import { Btn, Field, Modal, useAction, useToast } from './ui'
import { datum, eur } from './lib/format'
import { OHNE_VERMERK, mitVermerk } from './lib/versand'
import { xrechnungFehlend, xrechnungXml } from './lib/xrechnung'

export const b64 = (bytes) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export function signatur(firma) {
  if (firma?.email_signatur?.trim()) return firma.email_signatur.trim()
  return ['Mit freundlichen Grüßen', '', firma?.geschaeftsfuehrer || firma?.inhaber, firma?.name,
    [firma?.strasse, [firma?.plz, firma?.ort].filter(Boolean).join(' ')].filter(Boolean).join(' · '),
    firma?.telefon && `Tel. ${firma.telefon}`, firma?.email].filter((x) => x !== null && x !== undefined && x !== false).join('\n')
}

function anrede(K) {
  const name = [K.vorname, K.nachname].filter(Boolean).join(' ')
  if (!K.firmenname && K.nachname && /^herr$/i.test(K.anrede || '')) return `Sehr geehrter Herr ${K.nachname},`
  if (!K.firmenname && K.nachname && /^frau$/i.test(K.anrede || '')) return `Sehr geehrte Frau ${K.nachname},`
  if (name) return `Guten Tag ${name},`
  return 'Sehr geehrte Damen und Herren,'
}

/** Textvorlagen – im Dialog frei änderbar */
export function vorlage(art, d, firma, { offen, mitXml } = {}) {
  const K = d.K
  const fz = d.FZ?.kennzeichen ? ` für Ihr Fahrzeug ${d.FZ.kennzeichen}` : ''
  const bank = firma?.iban ? `Bankverbindung: ${ibanText(firma.iban)}${firma.bank ? ` (${firma.bank})` : ''}\nVerwendungszweck: ${d.nr}` : ''
  const xmlHinweis = mitXml ? '\n\nDie Rechnung liegt zusätzlich als E-Rechnung im Format XRechnung bei (XML-Datei). Das PDF dient der Ansicht.' : ''
  if (art === 'storno') {
    return {
      betreff: `Stornorechnung ${d.nr} zu Rechnung ${d.original?.rechnungsnr || ''} – ${firma?.name || ''}`.trim(),
      text: `${anrede(K)}\n\nanbei erhalten Sie die Stornorechnung ${d.nr} zu unserer Rechnung ${d.original?.rechnungsnr || ''} vom ${datum(d.original?.rechnungsdatum)}.\nGutschriftsbetrag: ${eur(Math.abs(d.brutto))}${xmlHinweis}\n\n${signatur(firma)}`,
    }
  }
  if (art === 'erinnerung') {
    return {
      betreff: `Zahlungserinnerung: Rechnung ${d.nr}`,
      text: `${anrede(K)}\n\nsicher ist es Ihrer Aufmerksamkeit entgangen: Unsere Rechnung ${d.nr} vom ${datum(d.datum)}${fz} war am ${datum(d.zahlungsziel)} fällig.\n\nOffener Betrag: ${eur(offen ?? d.brutto)}\n${bank}\n\nBitte überweisen Sie den Betrag innerhalb der nächsten 7 Tage. Die Rechnung hängen wir Ihnen noch einmal an.\nSollte sich Ihre Zahlung mit dieser Erinnerung überschnitten haben, betrachten Sie sie bitte als gegenstandslos.\n\n${signatur(firma)}`,
    }
  }
  return {
    betreff: `Rechnung ${d.nr} – ${firma?.name || ''}`.trim(),
    text: `${anrede(K)}\n\nvielen Dank für Ihren Auftrag. Anbei erhalten Sie unsere Rechnung ${d.nr} vom ${datum(d.datum)}${fz}.\n\nRechnungsbetrag: ${eur(d.brutto)}${d.zahlungsziel ? `\nZahlbar bis: ${datum(d.zahlungsziel)}` : ''}\n${bank}${xmlHinweis}\n\n${signatur(firma)}`,
  }
}

/** Ruft die Edge Function auf und liefert eine verständliche Fehlermeldung */
export async function mailSenden(body) {
  const { data, error } = await supabase.functions.invoke('mail-senden', { body })
  if (error) {
    const status = error.context?.status
    let msg = null
    try { msg = (await error.context.json()).error } catch { /* keine JSON-Antwort */ }
    if (msg) throw Object.assign(new Error(msg), { grenze: status === 429 })
    if (status === 404 || /Failed to send a request/i.test(error.message)) {
      if (status !== 404) throw new Error('Keine Antwort vom Versand. Vielleicht ist die E-Mail trotzdem raus: Bitte im Postfach unter „Gesendet“ nachsehen, bevor du noch einmal sendest. Klappt es nie, ist die Funktion „mail-senden“ in Supabase noch nicht eingerichtet.')
      throw new Error('Die Versand-Funktion „mail-senden“ ist in Supabase noch nicht eingerichtet (siehe Anleitung, Abschnitt E-Mail-Versand).')
    }
    if (status === 401 || status === 403) throw new Error('Nicht berechtigt – bitte neu anmelden.')
    throw new Error(`Der Versanddienst ist gerade nicht erreichbar${status ? ` (Fehler ${status})` : ''}. Bitte später erneut versuchen – die Rechnung wurde nicht verschickt.`)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

/**
 * Dialog zum Versenden einer Rechnung / Stornorechnung / Zahlungserinnerung.
 * art: 'rechnung' | 'storno' | 'erinnerung'
 */
export default function MailModal({ art, rechnung, daten, offen, pdfBytes, onClose, onSent }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const toast = useToast()
  const kundeMail = daten.K.email || ''
  const gewerbe = daten.K.typ === 'gewerbe'
  const [an, setAn] = useState(kundeMail)
  const [kopie, setKopie] = useState(!!firma?.email)
  const [speichern, setSpeichern] = useState(true)
  const [pdf, setPdf] = useState(true)
  const xmlDaten = { ...daten, K: { ...daten.K, email: daten.K.email || an.trim() } }
  const xmlFehlt = art === 'erinnerung' ? ['nicht bei Erinnerungen'] : xrechnungFehlend(xmlDaten)
  const [xml, setXml] = useState(gewerbe && xmlFehlt.length === 0)
  const start = vorlage(art, daten, firma, { offen, mitXml: gewerbe && xmlFehlt.length === 0 })
  const [betreff, setBetreff] = useState(start.betreff)
  const [text, setText] = useState(start.text)
  const [vorschau, setVorschau] = useState(null)

  const titel = { rechnung: 'Rechnung per E-Mail senden', storno: 'Stornorechnung per E-Mail senden', erinnerung: 'Zahlungserinnerung senden' }[art]

  const anhaengeBauen = async () => {
    const out = []
    if (pdf) out.push({ dateiname: `${daten.nr}.pdf`, base64: b64(await pdfBytes()), typ: 'application/pdf' })
    if (xml && !xmlFehlt.length) out.push({ dateiname: `${daten.nr}_xrechnung.xml`, base64: b64(new TextEncoder().encode(xrechnungXml(xmlDaten))), typ: 'application/xml' })
    return out
  }

  const senden = () => run(async () => {
    const empf = an.trim()
    if (!empf) throw new Error('Empfänger fehlt')
    const cc = kopie && firma?.email && firma.email !== empf ? firma.email : null
    const anhaenge = await anhaengeBauen()
    if (!anhaenge.length) throw new Error('Mindestens einen Anhang wählen')
    if (demoMode) {
      setVorschau({ an: empf, cc, betreff, text, anhaenge: anhaenge.map((a) => `${a.dateiname} (${Math.round((a.base64.length * 3) / 4 / 1024)} KB)`) })
      return
    }
    const log = { rechnung_id: rechnung.id, art, empfaenger: empf, cc, betreff, text, anhaenge: anhaenge.map((a) => a.dateiname) }
    const { vermerkt } = await mitVermerk(() => mailSenden({ an: empf, cc, betreff, text, antwortAn: firma?.email, anhaenge }), (v) => q(supabase.from('rechnung_versand').insert({ ...log, ...v })))
    if (!vermerkt) toast.err(new Error(OHNE_VERMERK))
    if (speichern && empf !== kundeMail && rechnung.kunde_id) {
      await q(supabase.from('kunde').update({ email: empf }).eq('id', rechnung.kunde_id)).catch(() => toast.err(new Error('Die E-Mail ist verschickt. Nur die neue Adresse ließ sich nicht beim Kunden speichern.')))
    }
    onSent?.()
    onClose()
  }, `E-Mail an ${an.trim()} gesendet`)

  if (vorschau) {
    return (
      <Modal title="Vorschau – so würde die E-Mail verschickt" onClose={onClose} wide
        footer={<><Btn onClick={() => setVorschau(null)}>Zurück</Btn><Btn variant="primary" onClick={onClose}>Schließen</Btn></>}>
        <div className="hinweis">Demo: Es wurde nichts verschickt. Mit eingerichtetem Supabase geht diese E-Mail über dein Postfach raus und wird im Versandprotokoll der Rechnung gespeichert.</div>
        <dl className="kv" style={{ marginBottom: 12 }}>
          <dt>Von</dt><dd>{firma?.name} &lt;{firma?.email || 'dein Postfach'}&gt;</dd>
          <dt>An</dt><dd>{vorschau.an}</dd>
          {vorschau.cc && <><dt>Kopie</dt><dd>{vorschau.cc}</dd></>}
          <dt>Betreff</dt><dd><b>{vorschau.betreff}</b></dd>
          <dt>Anhänge</dt><dd>{vorschau.anhaenge.map((a) => <div key={a}><Icon name="klammer" /> {a}</div>)}</dd>
        </dl>
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', background: 'var(--surface-2)', padding: 14, borderRadius: 6, margin: 0 }}>{vorschau.text}</pre>
      </Modal>
    )
  }

  return (
    <Modal title={titel} onClose={onClose} wide
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={senden} disabled={busy}>{busy ? 'Wird gesendet …' : demoMode ? 'Vorschau (Demo)' : 'Senden'}</Btn></>}>
      {demoMode && <div className="info">Demo: Statt zu senden wird dir angezeigt, was rausgehen würde.</div>}
      <div className="form">
        <Field label="An"><input type="email" value={an} onChange={(e) => setAn(e.target.value)} autoFocus={!an} placeholder="kunde@beispiel.de" /></Field>
        <label className="field check"><input type="checkbox" checked={kopie} onChange={(e) => setKopie(e.target.checked)} disabled={!firma?.email} /><span>Kopie an mich{firma?.email ? ` (${firma.email})` : ''}</span></label>
        {an.trim() && an.trim() !== kundeMail && (
          <label className="field check"><input type="checkbox" checked={speichern} onChange={(e) => setSpeichern(e.target.checked)} /><span>Adresse beim Kunden speichern</span></label>
        )}
        <Field label="Betreff" wide><input value={betreff} onChange={(e) => setBetreff(e.target.value)} /></Field>
        <Field label="Nachricht" wide><textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <div className="muted" style={{ fontSize: '.85rem', marginBottom: 4 }}>Anhänge</div>
        <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={pdf} onChange={(e) => setPdf(e.target.checked)} /><span><Icon name="klammer" /> {daten.nr}.pdf</span></label>
        <label className="field check" style={{ padding: '6px 0 0' }}>
          <input type="checkbox" checked={xml && !xmlFehlt.length} disabled={xmlFehlt.length > 0} onChange={(e) => setXml(e.target.checked)} />
          <span><Icon name="klammer" /> {daten.nr}_xrechnung.xml <span className="muted">(E-Rechnung{gewerbe ? ', für Geschäftskunden ab 2028 Pflicht' : ''})</span></span>
        </label>
        {art !== 'erinnerung' && xmlFehlt.length > 0 && <div className="muted" style={{ fontSize: '.8rem', marginTop: 4 }}>E-Rechnung nicht möglich, es fehlt: {xmlFehlt.join(', ')}</div>}
      </div>
    </Modal>
  )
}

/** Test-Mail aus den Einstellungen */
export function TestMailButton() {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const test = () => run(async () => {
    if (!firma?.email) throw new Error('Bitte zuerst die E-Mail-Adresse der Firma eintragen und speichern.')
    if (demoMode) throw new Error('In der Demo werden keine E-Mails verschickt.')
    const betreff = 'Test-Mail aus der Werkstatt-App'
    const text = `Hallo,\n\nwenn du diese E-Mail liest, funktioniert der Rechnungsversand.\n\n${signatur(firma)}`
    const log = { art: 'test', empfaenger: firma.email, betreff, text }
    await mitVermerk(() => mailSenden({ an: firma.email, betreff, text, anhaenge: [] }), (v) => q(supabase.from('rechnung_versand').insert({ ...log, ...v })))
  }, `Test-Mail an ${firma?.email} gesendet – bitte Postfach prüfen`)
  return <Btn onClick={test} disabled={busy}>Test-Mail an mich senden</Btn>
}
