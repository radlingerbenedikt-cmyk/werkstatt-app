import { nurAktive } from './lib/daten'
import { waNr } from './lib/kontakt'
import { useState } from 'react'
import Icon from './Icon'
import { supabase, q, rpc } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Card, Loading, useAction, useLoad } from './ui'
import KurzListe from './KurzListe'
import { datum, eur, num } from './lib/format'
import { NachrichtModal, anredeKurz } from './Annahme'
import { signatur } from './MailVersand'
import { einwilligungen, wegErlaubt } from './lib/werbung'


/** Günstigstes passendes Reifenangebot inkl. Montage für einen Satz (4 Stück) */
async function angebot(e) {
  const [reifen, montage] = await Promise.all([
    q(supabase.from('artikel').select('id, bezeichnung, hersteller, ust_satz').eq('aktiv', true).eq('reifen_dimension', e.dimension)),
    q(supabase.from('artikel').select('id, bezeichnung, ust_satz').eq('aktiv', true).ilike('bezeichnung', '%montage%').limit(1)),
  ])
  const preise = await Promise.all(reifen.map(async (a) => ({ ...a, vk: Number(await rpc('vk_preis', { p_artikel: a.id, p_kunde: e.kunde_id })) })))
  const m = montage[0] ? Number(await rpc('vk_preis', { p_artikel: montage[0].id, p_kunde: e.kunde_id })) : 0
  return preise.sort((a, b) => a.vk - b.vk).map((a) => ({ ...a, satzBrutto: Math.round(4 * (a.vk + m) * (1 + Number(a.ust_satz) / 100) * 100) / 100, mitMontage: m > 0 }))
}

export function angebotText(e, liste, firma) {
  const zeilen = liste.slice(0, 3).map((a) => `• ${a.bezeichnung}${a.hersteller ? ` (${a.hersteller})` : ''}: ${eur(a.satzBrutto)} für 4 Stück${a.mitMontage ? ' inkl. Montage und Wuchten' : ''}`)
  return `${anredeKurz({ anrede: e.anrede, vorname: e.vorname, nachname: e.nachname, firmenname: e.firmenname })}\n\nbei Ihren bei uns eingelagerten ${e.saison === 'winter' ? 'Winter' : e.saison === 'sommer' ? 'Sommer' : ''}reifen (${e.dimension}${e.kennzeichen ? `, ${e.kennzeichen}` : ''}) ist uns aufgefallen: ${e.grund}.\n${Number(e.profil_min) < (e.saison === 'sommer' ? 3 : 4) ? 'Bei dieser Profiltiefe lassen Bremsweg und Haftung bei Nässe deutlich nach.\n' : ''}${Number(e.dot_jahre) >= 6 ? 'Mit zunehmendem Alter härtet das Gummi aus – auch bei gutem Profil.\n' : ''}\nWir empfehlen, die Reifen beim nächsten Wechsel zu erneuern.${zeilen.length ? `\n\nUnser Angebot:\n${zeilen.join('\n')}` : ''}\n\nSagen Sie einfach kurz Bescheid, dann bestellen wir die Reifen rechtzeitig zum Wechseltermin.\n\n${signatur(firma)}\n\n—\nSie möchten keine Angebote mehr von uns? Antworten Sie kurz mit „Abmelden“.`
}

export default function ReifenAngebote({ kompakt, stand }) {
  const { firma } = useFirma()
  const [run] = useAction()
  const [alle, setAlle] = useState(false)
  const [mail, setMail] = useState(null)
  const state = useLoad(() => q(supabase.from('v_reifen_angebot').select('*').order('dringend', { ascending: false }).order('profil_min')).then(nurAktive), [stand])
  const einw = useLoad(() => q(supabase.from('einwilligung').select('kunde_id, zweck, widerrufen_am').is('widerrufen_am', null)).catch(() => []).then(einwilligungen), [stand])
  const liste = (state.data || []).filter((e) => alle || !e.angebot_am)

  const vorbereiten = (e, weg) => run(async () => {
    // Fenster sofort öffnen: Nach dem Laden hält der Browser es für Werbung und blockiert es, und das Angebot stünde trotzdem als verschickt da
    const fenster = weg === 'whatsapp' ? window.open('', '_blank') : null
    if (weg === 'whatsapp' && !fenster) throw new Error('Der Browser hat das WhatsApp-Fenster blockiert. Bitte Pop-ups für diese Seite erlauben.')
    try {
    const [k, a] = await Promise.all([q(supabase.from('kunde').select('anrede, vorname, nachname, firmenname').eq('id', e.kunde_id).single()), angebot(e)])
    const voll = { ...e, ...k }
    const text = angebotText(voll, a, firma)
    if (weg === 'whatsapp') {
      fenster.opener = null
      fenster.location.href = `https://wa.me/${waNr(e.telefon)}?text=${encodeURIComponent(text)}`
      await erledigt(e)
    } else setMail({ e, text })
    } catch (fehler) { fenster?.close(); throw fehler }
  })
  const erledigt = async (e) => {
    await q(supabase.from('reifeneinlagerung').update({ angebot_am: new Date().toISOString() }).eq('id', e.id))
    state.reload()
  }

  if (kompakt && !liste.length) return null
  return (
    <Card title={state.data ? `Neue Reifen anbieten (${liste.length})` : 'Neue Reifen anbieten'} actions={!kompakt && <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={alle} onChange={(x) => setAlle(x.target.checked)} /><span>auch schon angeboten</span></label>}>
      <Loading state={state} />
      {state.data && !liste.length && <p className="muted" style={{ margin: 0 }}>{state.data.length ? `Allen Kunden mit abgefahrenen oder alten Reifen ist schon etwas angeboten (${state.data.length}). Oben „alle“ ankreuzen, um sie zu sehen.` : 'Alle eingelagerten Reifen sind in Ordnung.'}</p>}
      <KurzListe liste={kompakt ? liste.slice(0, 5) : liste} erste={kompakt ? 5 : 3} name="Vorschläge">{(e) => (
        <div key={e.id} className="freigabe-zeile">
          <div style={{ flex: 1, minWidth: 200 }}>
            <b>{e.kunde}</b>{e.kennzeichen && ` · ${e.kennzeichen}`} · {e.dimension} {e.saison && <Badge color={e.saison === 'winter' ? 'blau' : 'orange'}>{e.saison}</Badge>}
            <div className="muted" style={{ fontSize: '.85rem' }}>
              {e.grund}{e.profil_min != null && !e.grund.includes('Profil') ? ` · Profil ${num(e.profil_min)} mm` : ''} · Platz {e.lagerplatz}
              {e.passende_artikel > 0 ? ` · ${e.passende_artikel} passende Reifen im Sortiment` : ' · kein passender Artikel angelegt'}
              {e.angebot_am && ` · angeboten am ${datum(e.angebot_am)}`}
            </div>
            {einw.data && !einw.data.mail.has(e.kunde_id) && <a href={`#/kunden/${e.kunde_id}`} style={{ fontSize: '.85rem' }}>Keine Einwilligung für E-Mail-Werbung</a>}
          </div>
          {e.dringend && <Badge color="rot">dringend</Badge>}
          <div className="actions">
            <Btn className="small" onClick={() => vorbereiten(e, 'mail')}><Icon name="mail" /> Angebot</Btn>
            {e.telefon && wegErlaubt(e, 'whatsapp', einw.data?.telefon) && <Btn className="small" onClick={() => vorbereiten(e, 'whatsapp')}><Icon name="chat" /> WhatsApp</Btn>}
            {!e.angebot_am && <Btn className="small" onClick={() => run(() => erledigt(e))}>erledigt</Btn>}
          </div>
        </div>
      )}</KurzListe>
      {mail && <NachrichtModal titel="Reifenangebot senden" art="reifenangebot" an={mail.e.email || ''} onClose={() => setMail(null)}
        betreff={`Ihre ${mail.e.saison === 'winter' ? 'Winter' : mail.e.saison === 'sommer' ? 'Sommer' : ''}reifen ${mail.e.dimension}: Zeit für neue?`}
        text={mail.text} onSent={() => erledigt(mail.e)} />}
    </Card>
  )
}
