import { useState } from 'react'
import { rpc } from '../supabase'
import { useAction, useLoad } from '../ui'
import { Klapp, useFrisch } from '../PortalTeil'
import TerminWahl, { dauerText } from '../TerminWahl'
import { portalTerminArgumente, terminStatus } from '../lib/portaltermine'
import { zeitText } from '../lib/format'

const zeit = (x) => zeitText(x, { dateStyle: 'medium', timeStyle: 'short' })

/** Angefragte Termine und neue Anfrage: Fahrzeug → Leistung → Tag → Uhrzeit, alles zum Antippen */
export default function PortalTermine({ token, takt, fahrzeuge, innen, offen }) {
  const angebot = useLoad(() => rpc('termin_angebot'), [])
  const liste = useFrisch(() => rpc('portal_termine', { p_token: token }), takt)
  const autos = fahrzeuge.filter((f) => f.kennzeichen)
  const [wahl, setWahl] = useState(''), [kzWahl, setKz] = useState(''), [start, setStart] = useState(''), [notiz, setNotiz] = useState('')
  const kz = kzWahl || (autos.length === 1 ? autos[0].kennzeichen : '')   // bei nur einem Auto gibt es nichts zu wählen
  const [run, busy] = useAction()
  const optionen = [...(angebot.data?.aktionen || []).filter((x) => x.frei > 0).map((x) => ({ ...x, art: 'aktion' })), ...(angebot.data?.leistungen || []).map((x) => ({ ...x, art: 'leistung', titel: x.name }))]
  const item = optionen.find((x) => `${x.art}:${x.id}` === wahl)
  const slots = useLoad(async () => (item ? (await rpc(item.art === 'aktion' ? 'aktion_slots' : 'termin_slots', item.art === 'aktion' ? { p_aktion: item.id } : { p_leistung: item.id, p_tage: 28 }) || []).map((x) => (typeof x === 'string' ? x : x.start)) : []), [wahl])
  const senden = (e) => {
    e.preventDefault()
    run(async () => {
      try { await rpc('portal_termin_buchen', portalTerminArgumente(token, kz, item, start, notiz, slots.data)); setStart(''); setWahl(''); setNotiz(''); liste.reload() } finally { slots.reload() }
    }, 'Terminanfrage gesendet. Wir bestätigen den Termin noch.')
  }
  const termine = liste.data || []
  return (
    <Klapp icon="plan" titel="Termine" kurz={termine.length || 'online wählen'} innen={innen} offen={offen}>
      {liste.error && !liste.data ? <p>Terminliste nicht verfügbar. <button className="btn" onClick={liste.reload}>Erneut versuchen</button></p>
        : termine.map((t) => <div className="portal-zeile" key={t.id}><div><b>{t.leistung}</b><div>{t.kennzeichen} · {zeit(t.start)}</div><div>{terminStatus(t.status)}</div></div></div>)}
      {angebot.error ? <p>Online-Termine sind gerade nicht verfügbar.</p> : angebot.loading ? <p>Lädt …</p>
        : !angebot.data?.firma?.online ? <p>Online-Termine sind gerade nicht möglich. Bitte rufen Sie uns an.</p>
          : !autos.length ? <p>Für einen Online-Termin fehlt noch Ihr Fahrzeug. Bitte schreiben Sie uns kurz.</p>
            : <form onSubmit={senden} className="portal-termin">
              <h3>Neuer Termin</h3>
              {autos.length > 1 && <><div className="label">Welches Fahrzeug?</div>
                <div className="chips" role="group" aria-label="Fahrzeug wählen">{autos.map((f) => <button key={f.kennzeichen} type="button" aria-pressed={kz === f.kennzeichen} className={`chip ${kz === f.kennzeichen ? 'an' : ''}`} onClick={() => setKz(f.kennzeichen)}>{f.kennzeichen}</button>)}</div></>}
              <div className="label">Was dürfen wir machen?</div>
              <div className="paket-wahl" role="group" aria-label="Leistung wählen">{optionen.map((x) => { const k = `${x.art}:${x.id}`; return (
                <button key={k} type="button" aria-pressed={wahl === k} className={wahl === k ? 'an' : ''} onClick={() => { setWahl(k); setStart('') }}>
                  <span className="zeile-zwischen"><b>{x.titel}</b><span className="muted">{x.preis_text || ''}</span></span>
                  <span className="muted">{x.art === 'aktion' ? `Aktion · noch ${x.frei} frei` : `ca. ${dauerText(x.dauer_min)}`}</span>
                </button>) })}</div>
              {item && (slots.loading ? <p role="status">Suche freie Zeiten …</p> : slots.error ? <p>Freie Zeiten sind gerade nicht verfügbar. <button type="button" className="link" onClick={slots.reload}>Nochmal laden</button></p>
                : !slots.data?.length ? <p>Dafür ist gerade nichts frei. Bitte rufen Sie uns an.</p> : <TerminWahl key={wahl} slots={slots.data} zeit={start} onZeit={setStart} />)}
              {start && <>
                <label className="field">Anmerkung (optional)<textarea rows={2} maxLength={500} value={notiz} onChange={(e) => setNotiz(e.target.value)} /></label>
                {!kz && <p className="muted">Bitte noch oben das Fahrzeug antippen.</p>}
                <button className="btn primary gross voll" disabled={busy || !kz || !slots.data?.includes(start)}>{zeit(start)} anfragen</button>
              </>}
            </form>}
      <p className="muted">Ein Termin gilt erst, wenn wir ihn bestätigt haben. Zum Verschieben oder Absagen schreiben Sie uns einfach.</p>
    </Klapp>
  )
}
