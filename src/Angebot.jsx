import { useState } from 'react'
import { supabase, q } from './supabase'
import { Badge, Btn, Card, useAction } from './ui'
import { useFirma } from './App'
import { NachrichtModal, anredeKurz } from './Annahme'
import { b64, signatur } from './MailVersand'
import PdfViewer from './PdfViewer'
import { datum, download, isoDatum } from './lib/format'
import { rechnungsDaten } from './lib/rechnungsdaten'
import { angebotsnr } from './lib/vorgaenge'

const STAND = { offen: ['Muss geschrieben werden', 'gelb'], verschickt: ['Wartet auf Antwort', 'blau'], zugesagt: ['Zugesagt', 'gruen'] }

/** Kostenvoranschlag zum ganzen Auftrag: aus den Positionen als PDF, verschicken, Antwort eintragen */
export default function AngebotKarte({ auftrag: a, positionen, gesperrt, onChange, onAbgelehnt }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [pdf, setPdf] = useState(null)
  const [mail, setMail] = useState(false)
  const name = `Kostenvoranschlag_${angebotsnr(a)}.pdf`
  const bytes = async () => {
    if (!positionen.length) throw new Error('Bitte zuerst Arbeit und Teile eintragen')
    const { rechnungPdf } = await import('./lib/pdf')
    return rechnungPdf(rechnungsDaten({ status: 'entwurf', typ: 'angebot', rechnungsnr: angebotsnr(a), rechnungsdatum: isoDatum(), km_stand: a.km_stand },
      positionen.map((p) => ({ ...p, ust_satz: p.ust_satz ?? firma.standard_ust })), { firma, kunde: a.kunde, fahrzeug: a.fahrzeug }))
  }
  const setzen = (angebot, text) => run(async () => {
    await q(supabase.from('auftrag').update({ angebot, angebot_am: angebot === 'offen' ? null : new Date().toISOString() }).eq('id', a.id))
    onChange()
  }, text)
  const [text, farbe] = STAND[a.angebot]
  return (
    <Card title="Angebot" actions={!gesperrt && <>
      <Btn onClick={() => run(async () => setPdf(await bytes()))} disabled={busy}>PDF ansehen</Btn>
      {a.angebot !== 'zugesagt' && <Btn variant={a.angebot === 'offen' ? 'primary' : undefined} onClick={() => run(async () => { await bytes(); setMail(true) })} disabled={busy}>Per E-Mail senden</Btn>}
      {a.angebot === 'offen' && <Btn onClick={() => setzen('verschickt', 'Angebot ist verschickt')} disabled={busy}>Schon verschickt</Btn>}
      {a.angebot === 'verschickt' && <><Btn variant="primary" onClick={() => setzen('zugesagt', 'Zugesagt')} disabled={busy}>Kunde sagt zu</Btn><Btn onClick={onAbgelehnt} disabled={busy}>Kunde sagt ab</Btn></>}
    </>}>
      <p style={{ margin: 0 }}><Badge color={farbe}>{text}</Badge>{a.angebot_am && ` ${a.angebot === 'zugesagt' ? 'am' : 'verschickt am'} ${datum(isoDatum(new Date(a.angebot_am)))}`}
        {a.angebot === 'offen' && !positionen.length && <span className="muted"> Unten Arbeit und Teile eintragen, daraus wird der Kostenvoranschlag.</span>}
        {a.angebot === 'zugesagt' && !a.termin && !a.da_seit && !a.unterschrieben_am && <span className="muted"> Jetzt oben einen Termin eintragen.</span>}</p>
      {pdf && <PdfViewer bytes={pdf} titel={`Kostenvoranschlag ${angebotsnr(a)}`} onClose={() => setPdf(null)} onSave={() => download(pdf, name, 'application/pdf')} />}
      {mail && <NachrichtModal titel="Angebot verschicken" kunde={a.kunde} art="angebot" auftragId={a.id} an={a.kunde.email || ''}
        betreff={`Kostenvoranschlag${a.fahrzeug?.kennzeichen ? ` für ${a.fahrzeug.kennzeichen}` : ''}`}
        text={`${anredeKurz(a.kunde)}\n\nanbei der Kostenvoranschlag für Ihr Fahrzeug ${a.fahrzeug?.kennzeichen || ''}. Wenn alles passt, geben Sie uns kurz Bescheid, dann machen wir einen Termin aus.\n\n${signatur(firma)}`}
        anhaenge={async () => [{ dateiname: name, typ: 'application/pdf', base64: b64(await bytes()) }]}
        onClose={() => setMail(false)} onSent={() => setzen('verschickt')} />}
    </Card>
  )
}
