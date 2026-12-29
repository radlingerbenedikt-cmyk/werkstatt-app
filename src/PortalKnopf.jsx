import { useState } from 'react'
import KontaktKnoepfe from './KontaktKnoepfe'
import { useFirma } from './App'
import { Btn, Modal, useAction, useToast } from './ui'
import { portalLinkFuer } from './lib/portallink'
import { NachweisHinweis } from './PortalTor'

/** Kundenportal gleich am Auftrag: ansehen, kopieren oder auf dem Weg des Kunden schicken */
export default function PortalKnopf({ kunde, auftrag, className = '' }) {
  const { firma } = useFirma()
  const toast = useToast()
  const [run, busy] = useAction()
  const [link, setLink] = useState(null)
  const text = `Ihr Kundenbereich bei ${firma?.name || 'uns'}: Hier sehen Sie, wie weit wir mit Ihrem Auto sind, und können uns schreiben:\n${link}\n\nBeim ersten Öffnen fragen wir zur Sicherheit kurz nach Ihrer Anschrift oder Fahrgestellnummer.`
  const kopieren = async () => { try { await navigator.clipboard.writeText(link); toast.ok(`Link für ${kunde.anzeigename} kopiert`) } catch { toast.err('Kopieren ging nicht. Bitte den Link markieren und selbst kopieren.') } }
  return <>
    <Btn className={className} data-taste="p" disabled={busy} onClick={() => run(async () => { setLink(await portalLinkFuer(kunde.id)) })}>Kundenportal</Btn>
    {link && <Modal title={`Kundenportal von ${kunde.anzeigename}`} onClose={() => setLink(null)}
      footer={<><Btn onClick={kopieren}>Link kopieren</Btn><Btn variant="primary" onClick={() => { window.location.hash = link.slice(link.indexOf('#')) }}>Ansehen, wie der Kunde</Btn></>}>
      <p style={{ marginTop: 0 }}>Der Kunde sieht dort den Stand seines Autos, offene Freigaben und Rechnungen und kann euch schreiben. Er braucht kein Passwort, bestätigt aber einmal, dass er es ist.</p>
      <NachweisHinweis link={link} />
      <div className="mono portal-link">{link}</div>
      <p><b>Link schicken</b></p>
      <KontaktKnoepfe K={kunde} wunsch={auftrag?.kontakt_weg} auftragId={auftrag?.id} text={text} betreff={`Ihr Kundenbereich bei ${firma?.name || 'uns'}`} />
    </Modal>}
  </>
}
