import { useEffect, useRef, useState } from 'react'
import { supabase, q, demoMode } from './supabase'
import { useFirma } from './App'
import { Btn, Loading, useAction } from './ui'
import { versuche } from './lib/offline'
import './lib/offline-jobs'
import { registriere } from './lib/offline'
import { mailSenden, signatur } from './MailVersand'
import { anrede, portalLink } from './lib/kundentexte'
import { portalAktiv } from './lib/kundenlink'
import { neuesAktualisieren } from './lib/neues'
import { Diktat } from './Annahme'

registriere('nachricht', async (n) => {
  const da = await q(supabase.from('nachricht').select('id').eq('id', n.id))
  if (!da.length) await q(supabase.from('nachricht').insert(n))
})

export const autorName = (a) => (!a || /^(postgres|demo|authenticated|anon|authenticator)$/.test(a) ? 'Du' : a.split('@')[0].split(/[._]/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' '))

const zeit = (d) => {
  const t = new Date(d)
  return t.toDateString() === new Date().toDateString() ? t.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : t.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
}

const MAX = 300   // die neuesten; ältere bleiben gespeichert

/** Ein Gesprächsverlauf: Kunden-Chat (kanal 'kunde') oder Team-Chat (kanal 'team', optional zu einem Auftrag) */
export default function ChatThread({ kanal, kunde, auftragId = null, hoehe = 360, onGesendet }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [liste, setListe] = useState(null)
  const [gestoert, setGestoert] = useState(null)   // sonst sähe ein abgebrochenes Laden aus wie ein leerer Chat
  const [wartend, setWartend] = useState([])
  const [text, setText] = useState('')
  const [mail, setMail] = useState(false)
  const box = useRef()

  const laden = async () => {
    let s = supabase.from('nachricht').select('*').eq('kanal', kanal).order('erstellt_am', { ascending: false }).limit(MAX)
    if (kanal === 'kunde') s = s.eq('kunde_id', kunde.id)
    else s = auftragId ? s.eq('auftrag_id', auftragId) : s.is('auftrag_id', null)
    try {
      const l = (await q(s)).reverse()
      setListe(l); setGestoert(null)
      if (kanal === 'kunde' && l.some((n) => n.von === 'kunde' && !n.gelesen_am)) {
        await q(supabase.from('nachricht').update({ gelesen_am: new Date().toISOString() }).eq('kunde_id', kunde.id).eq('von', 'kunde').is('gelesen_am', null))
        neuesAktualisieren().catch(() => {})
      }
    } catch (e) { setGestoert(e) }
  }
  useEffect(() => { laden(); const t = setInterval(laden, 8000); return () => clearInterval(t) }, [kanal, kunde?.id, auftragId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [liste?.at(-1)?.id, wartend.length])

  const senden = () => run(async () => {
    const t = text.trim()
    if (!t) return
    const n = { id: crypto.randomUUID(), kanal, kunde_id: kanal === 'kunde' ? kunde.id : null, auftrag_id: auftragId, von: 'werkstatt', text: t }
    setText('')
    let r
    try { r = await versuche('nachricht', n, 'Nachricht') } catch (e) { setText((x) => x || t); throw e }   // nichts verloren, wenn das Senden scheitert
    if (r.offline) setWartend((w) => [...w, { ...n, erstellt_am: new Date().toISOString(), wartet: true }])
    else await laden()
    if (kanal === 'kunde' && mail && kunde.email && !r.offline) {
      let token = kunde.portal_token
      if (!portalAktiv(kunde)) { token = crypto.randomUUID(); await q(supabase.from('kunde').update({ portal_token: token }).eq('id', kunde.id)) }
      const betreff = `Nachricht von ${firma?.name || 'Ihrer Werkstatt'}`
      const body = `${anrede(kunde)}\n\n${t}\n\nAntworten können Sie hier: ${portalLink(token)}\n\n${signatur(firma)}`
      if (!demoMode) {
        await mailSenden({ an: kunde.email, betreff, text: body, antwortAn: firma?.email, anhaenge: [] })
        await q(supabase.from('rechnung_versand').insert({ art: 'chat', empfaenger: kunde.email, betreff, text: body, status: 'gesendet' }))
      }
    }
    onGesendet?.()
  }, kanal === 'kunde' && mail && kunde?.email ? (demoMode ? 'Gesendet (Demo: E-Mail-Hinweis würde rausgehen)' : 'Gesendet + E-Mail-Hinweis') : undefined)

  const alle = [...(liste || []), ...wartend]
  return (
    <div className="chat">
      <div className="chat-verlauf" ref={box} style={{ maxHeight: hoehe }}>
        {liste === null && <Loading state={{ error: gestoert, loading: !gestoert, reload: laden }} />}
        {liste && !alle.length && <div className="muted chat-leer">{kanal === 'kunde' ? 'Noch keine Nachrichten. Der Kunde sieht sie in seinem Portal.' : 'Noch nichts geschrieben.'}</div>}
        {liste?.length >= MAX && <div className="muted chat-leer">Hier stehen die neuesten {MAX} Nachrichten.</div>}
        {alle.map((n) => (
          <div key={n.id} className={`blase ${n.von === 'werkstatt' ? 'ich' : 'du'}`}>
            {(kanal === 'team' || n.von === 'kunde') && <div className="blase-autor">{n.von === 'kunde' ? (n.autor || kunde?.anzeigename) : autorName(n.autor)}</div>}
            {n.bild && <img src={n.bild} alt="" />}
            <div className="blase-text">{n.text}</div>
            <div className="blase-zeit">{n.wartet ? '⏳ wartet auf Netz' : zeit(n.erstellt_am)}{kanal === 'kunde' && n.von === 'werkstatt' && !n.wartet && (n.gelesen_am ? ' · ✓✓ gelesen' : ' · ✓')}</div>
          </div>
        ))}
      </div>
      <form className="chat-eingabe" onSubmit={(e) => { e.preventDefault(); senden() }}>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={kanal === 'kunde' ? `Nachricht an ${kunde?.anzeigename || 'Kunde'} …` : 'Nachricht ans Team …'} aria-label="Nachricht"
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); senden() } }} />
        <div className="chat-knoepfe">
          <Diktat onText={(t) => setText((x) => [x, t].filter(Boolean).join(' '))} />
          <Btn type="submit" variant="primary" disabled={busy || !text.trim()}>Senden</Btn>
        </div>
      </form>
      {kanal === 'kunde' && kunde?.email && (
        <label className="field check" style={{ padding: '4px 0 0' }}><input type="checkbox" checked={mail} onChange={(e) => setMail(e.target.checked)} /><span>zusätzlich per E-Mail Bescheid geben (mit Link zum Antworten)</span></label>
      )}
    </div>
  )
}
