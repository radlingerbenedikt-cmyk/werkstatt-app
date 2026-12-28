import { useState } from 'react'
import { supabase, q, rpc } from './supabase'
import { Badge, Btn, Card, Modal, useAction, useLoad } from './ui'
import KontaktKnoepfe from './KontaktKnoepfe'
import { portalLinkFuer } from './lib/portallink'
import { portalVeraltet } from './lib/portalangebot'
import { falls, gibtEsNicht } from './lib/ladefehler'
import { useFirma } from './App'
import { NachrichtModal, anredeKurz } from './Annahme'
import { b64, signatur } from './MailVersand'
import PdfViewer from './PdfViewer'
import { datum, download, eur, isoDatum } from './lib/format'
import { rechnungsDaten } from './lib/rechnungsdaten'
import { angebotsnr } from './lib/vorgaenge'

const STAND = { offen: ['Muss geschrieben werden', 'gelb'], verschickt: ['Wartet auf Antwort', 'blau'], zugesagt: ['Zugesagt', 'gruen'] }

/** Kostenvoranschlag zum ganzen Auftrag: aus den Positionen als PDF, verschicken, Antwort eintragen */
export default function AngebotKarte({ auftrag: a, positionen, gesperrt, onChange, onAbgelehnt }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [pdf, setPdf] = useState(null)
  const [mail, setMail] = useState(false)
  const [link, setLink] = useState(null)
  // Was im Kundenportal steht (Migration 110)
  const imPortal = useLoad(() => falls(q(supabase.from('angebot').select('*').eq('auftrag_id', a.id).neq('status', 'zurueckgezogen').order('erstellt_am', { ascending: false }).limit(1)), []), [a.id, a.angebot, a.angebot_am])
  const n = imPortal.data?.[0], wartet = n?.status === 'offen' && a.angebot === 'verschickt'
  const abgelaufen = wartet && n.gueltig_bis < isoDatum()
  const veraltet = wartet && portalVeraltet(n, positionen, firma.standard_ust)
  const insPortal = () => run(async () => {
    try { await rpc('angebot_ins_portal', { p_auftrag: a.id }) } catch (e) { if (gibtEsNicht(e)) throw new Error('Dafür fehlt in der Datenbank noch die Erweiterung 110.'); throw e }
    onChange(); imPortal.reload(); setLink(await portalLinkFuer(a.kunde.id))
  }, 'Der Kunde sieht das Angebot jetzt im Portal')
  const name = `Kostenvoranschlag_${angebotsnr(a)}.pdf`
  const bytes = async () => {
    if (!positionen.length) throw new Error('Bitte zuerst Arbeit und Teile eintragen')
    const { rechnungPdf } = await import('./lib/pdf')
    return rechnungPdf(rechnungsDaten({ status: 'entwurf', typ: 'angebot', rechnungsnr: angebotsnr(a), rechnungsdatum: isoDatum(), km_stand: a.km_stand },
      positionen.map((p) => ({ ...p, ust_satz: p.ust_satz ?? firma.standard_ust })), { firma, kunde: a.kunde, fahrzeug: a.fahrzeug }))
  }
  const setzen = (angebot, text) => run(async () => {
    await q(supabase.from('auftrag').update({ angebot, angebot_am: angebot === 'offen' ? null : new Date().toISOString() }).eq('id', a.id).eq('angebot', a.angebot)).finally(onChange)   // hat der Kunde inzwischen im Portal zugesagt, bleibt es dabei
  }, text)
  const [text, farbe] = STAND[a.angebot]
  return (
    <Card title="Angebot" actions={!gesperrt && <>
      <Btn onClick={() => run(async () => setPdf(await bytes()))} disabled={busy}>PDF ansehen</Btn>
      {a.angebot !== 'zugesagt' && (!wartet || veraltet || abgelaufen) && <Btn variant="primary" onClick={insPortal} disabled={busy}>{n ? 'Neu ins Kundenportal stellen' : 'Ins Kundenportal stellen'}</Btn>}
      {wartet && <Btn onClick={() => run(async () => setLink(await portalLinkFuer(a.kunde.id)))} disabled={busy}>Link schicken</Btn>}
      {a.angebot !== 'zugesagt' && <Btn onClick={() => run(async () => { await bytes(); setMail(true) })} disabled={busy}>Per E-Mail senden</Btn>}
      {a.angebot === 'offen' && <Btn onClick={() => setzen('verschickt', 'Angebot ist verschickt')} disabled={busy}>Schon verschickt</Btn>}
      {a.angebot === 'verschickt' && <><Btn variant="primary" onClick={() => setzen('zugesagt', 'Zugesagt')} disabled={busy}>Kunde sagt zu</Btn><Btn onClick={onAbgelehnt} disabled={busy}>Kunde sagt ab</Btn></>}
    </>}>
      <p style={{ margin: 0 }}><Badge color={farbe}>{text}</Badge>{a.angebot_am && ` ${a.angebot === 'zugesagt' ? 'am' : 'verschickt am'} ${datum(isoDatum(new Date(a.angebot_am)))}`}
        {a.angebot === 'offen' && !positionen.length && <span className="muted"> Unten Arbeit und Teile eintragen, daraus wird der Kostenvoranschlag.</span>}
        {a.angebot === 'zugesagt' && !a.termin && !a.da_seit && !a.unterschrieben_am && <span className="muted"> Jetzt oben einen Termin eintragen.</span>}</p>
      {wartet && <p className={veraltet || abgelaufen ? 'hinweis' : 'muted'} style={{ margin: '8px 0 0' }}>{abgelaufen ? 'Das Angebot im Kundenportal ist abgelaufen.'
        : veraltet ? `Seit dem Einstellen wurde etwas geändert. Der Kunde sieht noch den alten Stand über ${eur(n.brutto)}.`
        : `Im Kundenportal über ${eur(n.brutto)}, gültig bis ${datum(n.gueltig_bis)}. Der Kunde kann dort selbst bestätigen.`}{' '}
        <button type="button" className="link" disabled={busy} onClick={() => run(async () => { await rpc('angebot_zurueckziehen', { p_auftrag: a.id }); onChange(); imPortal.reload() }, 'Aus dem Portal genommen')}>Aus dem Portal nehmen</button></p>}
      {n?.status === 'abgelehnt' && a.angebot !== 'zugesagt' && <p className="hinweis" style={{ margin: '8px 0 0' }}>Der Kunde hat das Angebot im Portal abgelehnt. Positionen ändern und neu einstellen, oder „Kunde sagt ab“.</p>}
      {n?.status === 'bestaetigt' && a.angebot === 'zugesagt' && <p className="muted" style={{ margin: '8px 0 0' }}>Vom Kunden im Portal bestätigt, {eur(n.brutto)}.</p>}
      {link && <Modal title="Angebot im Kundenportal" onClose={() => setLink(null)} footer={<><Btn onClick={() => { window.location.hash = link.slice(link.indexOf('#')) }}>Ansehen, wie der Kunde</Btn><Btn variant="primary" onClick={() => setLink(null)}>Fertig</Btn></>}>
        <p style={{ marginTop: 0 }}>{a.kunde.anzeigename} kann das Angebot dort lesen, als PDF speichern und bestätigen. Jetzt noch den Link schicken:</p>
        <KontaktKnoepfe K={a.kunde} wunsch={a.kontakt_weg} auftragId={a.id} betreff={`Ihr Angebot ${angebotsnr(a)}`} text={`Ihr Angebot${a.fahrzeug?.kennzeichen ? ` für ${a.fahrzeug.kennzeichen}` : ''} ist fertig. Hier können Sie es ansehen und bestätigen:\n${link}\n\nDer Link ist persönlich, bitte nicht weitergeben.`} />
      </Modal>}
      {pdf && <PdfViewer bytes={pdf} titel={`Kostenvoranschlag ${angebotsnr(a)}`} onClose={() => setPdf(null)} onSave={() => download(pdf, name, 'application/pdf')} />}
      {mail && <NachrichtModal titel="Angebot verschicken" kunde={a.kunde} art="angebot" auftragId={a.id} an={a.kunde.email || ''}
        betreff={`Kostenvoranschlag${a.fahrzeug?.kennzeichen ? ` für ${a.fahrzeug.kennzeichen}` : ''}`}
        text={`${anredeKurz(a.kunde)}\n\nanbei der Kostenvoranschlag für Ihr Fahrzeug ${a.fahrzeug?.kennzeichen || ''}. Wenn alles passt, geben Sie uns kurz Bescheid, dann machen wir einen Termin aus.\n\n${signatur(firma)}`}
        anhaenge={async () => [{ dateiname: name, typ: 'application/pdf', base64: b64(await bytes()) }]}
        onClose={() => setMail(false)} onSent={() => setzen('verschickt')} />}
    </Card>
  )
}
