import { useState } from 'react'
import Icon from './Icon'
import { useFirma } from './App'
import { NachrichtModal, anredeKurz } from './Annahme'
import { signatur } from './MailVersand'
import { useBreit } from './lib/halter'
import { IM_BROWSER, KONTAKT, kontaktLinks, kontaktListe } from './lib/kontakt'

const ICON = { telefon: 'telefon', whatsapp: 'chat', sms: 'mail', telegram: 'chat', signal: 'chat', email: 'mail' }

/** Anrufen, WhatsApp, SMS und E-Mail. Was der Kunde sich wünscht, steht vorn und ist hervorgehoben. */
export default function KontaktKnoepfe({ K, wunsch, text = '', betreff = '', auftragId, gross }) {
  const { firma } = useFirma()
  const [mail, setMail] = useState(false), [alle, setAlle] = useState(false), breit = useBreit()
  const links = kontaktLinks(K, text), gewollt = kontaktListe(wunsch)
  const wege = KONTAKT.filter(([k]) => links[k] || k === 'email').sort(([a], [b]) => gewollt.includes(b) - gewollt.includes(a))
  if (!K) return null
  // Am Handy nur die häufigen und gewünschten Wege, der Rest hinter „Mehr“
  const vorn = wege.filter(([k]) => ['telefon', 'whatsapp'].includes(k) || gewollt.includes(k)), knapp = !breit && vorn.length > 0 && wege.length - vorn.length > 1
  const inhalt = (k, l) => <><Icon name={ICON[k]} /> {k === 'telefon' ? 'Anrufen' : l}</>
  const klasse = (k) => `btn ${gross ? 'gross' : ''} ${gewollt.includes(k) ? 'gewuenscht' : ''}`
  return <>
    <div className="kontakt-knoepfe">
      {(knapp && !alle ? vorn : wege).map(([k, l]) => (k === 'email'
        ? <button key={k} type="button" className={klasse(k)} onClick={() => setMail(true)}>{inhalt(k, l)}</button>
        : <a key={k} className={klasse(k)} href={links[k]} onClick={() => { if (text && k !== 'telefon') navigator.clipboard?.writeText(text).catch(() => {}) }} {...(IM_BROWSER.includes(k) ? { target: '_blank', rel: 'noreferrer' } : {})}>{inhalt(k, l)}</a>))}
      {knapp && <button type="button" className={klasse('')} aria-expanded={alle} aria-label={alle ? 'Weniger Kontaktwege' : 'Mehr Kontaktwege'} onClick={() => setAlle(!alle)}>{alle ? 'Weniger' : 'Mehr'}</button>}
    </div>
    {mail && <NachrichtModal titel={`E-Mail an ${K.anzeigename || 'Kunde'}`} art="chat" auftragId={auftragId} an={K.email || ''} kunde={K} betreff={betreff}
      text={`${anredeKurz(K)}\n\n${text}\n\n${signatur(firma)}`} onClose={() => setMail(false)} />}
  </>
}
