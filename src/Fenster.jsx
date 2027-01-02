import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { demoMode } from './supabase'
import Icon from './Icon'
import { useToast } from './ui'
import { cockpitAn } from './lib/halter'
import { offeneFelder } from './lib/felder'
import { EINGABE, fensterHoeren, imHauptfenster, istEinzelheit, istEingabe, istZweites, zweitesOeffnen } from './lib/fenster'

function eingabeOffen() {
  const a = document.activeElement
  return offeneFelder.size > 0 || !!document.querySelector('.modal-bg') || (/^(INPUT|TEXTAREA)$/.test(a?.tagName || '') && !/^(checkbox|radio|button)$/.test(a.type) && !!a.value)
}

/** Übersicht aktuell halten: sofort nach dem Speichern im anderen Fenster, im zweiten Fenster und im iPad-Cockpit zusätzlich jede Minute */
export function useLive(neuLaden) {
  const ref = useRef(neuLaden); ref.current = neuLaden
  useEffect(() => {
    let wartet = false
    const los = () => { if (eingabeOffen()) { wartet = true; return } wartet = false; ref.current() }
    const nachholen = () => { if (wartet) setTimeout(() => wartet && los(), 300) }
    window.addEventListener('werkstatt-neu-laden', los)
    window.addEventListener('focusout', nachholen)
    const uhr = setInterval(() => { if ((istZweites() || cockpitAn()) && !document.hidden && !document.body.classList.contains('zieht') && navigator.onLine) los() }, 60000)
    return () => { window.removeEventListener('werkstatt-neu-laden', los); window.removeEventListener('focusout', nachholen); clearInterval(uhr) }
  }, [])
}

const ORT = 'werkstatt-zweit-einzelheiten'
/** Verbindet beide Fenster. Im zweiten: Klick auf Auftrag oder Kunde öffnet ihn im Hauptfenster (abschaltbar) */
export function FensterVerbindung() {
  const nav = useNavigate(), loc = useLocation(), toast = useToast(), zweit = istZweites(), eingabe = istEingabe()
  const [drueben, setDrueben] = useState(() => { try { return localStorage.getItem(ORT) !== 'hier' } catch { return true } })
  useEffect(() => fensterHoeren({ zeige: (p) => { nav(p); window.focus() }, frei: () => !eingabeOffen() }), [nav])
  useEffect(() => { document.documentElement.classList.toggle('zweites-fenster', zweit) }, [zweit])
  const vorher = useRef(null)
  useEffect(() => {
    const pfad = loc.pathname + loc.search, von = vorher.current
    vorher.current = pfad
    if (!zweit || eingabe || !drueben || !von || istEinzelheit(von) || !istEinzelheit(loc.pathname)) return
    imHauptfenster(pfad).then((ja) => { if (ja) { nav(von, { replace: true }); toast.ok('Im Hauptfenster geöffnet') } })
  }, [loc.pathname, loc.search])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!zweit) return null
  return (
    <div className="zweit-leiste">
      <b>{eingabe ? 'Eingabe' : 'Zweites Fenster'}</b>
      {(eingabe ? [['/checkin', 'Check-in'], ['/auftraege', 'Aufträge'], ['/kunden', 'Kunden'], ['/scannen', 'Scannen'], ['/stempeluhr', 'Stempeluhr'], ['/wareneingang', 'Wareneingang']] : [['/plan', 'Terminplan'], ['/leitstand', 'Leitstand'], ['/auftraege', 'Aufträge'], ['/halle', 'Halle'], ['/tickets', 'Tickets'], ['/', 'Übersicht']]).map(([p, n]) => <button key={p} type="button" aria-pressed={loc.pathname === p} onClick={() => nav(p)}>{n}</button>)}
      {!eingabe && <label><input type="checkbox" checked={drueben} onChange={(e) => { setDrueben(e.target.checked); try { localStorage.setItem(ORT, e.target.checked ? 'dort' : 'hier') } catch { /* Speicher gesperrt */ } }} /> Einzelheiten im Hauptfenster öffnen</label>}
    </div>
  )
}

export function FensterKnopf() {
  const loc = useLocation(), toast = useToast()
  if (istZweites()) return null
  const auf = (pfad, name) => {
    if (!zweitesOeffnen(pfad, name)) return toast.err('Der Browser hat das Fenster blockiert. Bitte Pop-ups für diese Seite erlauben.')
    if (demoMode) toast.ok('In der Demo hat jedes Fenster eigene Daten. In der echten App laufen alle zusammen.')
  }
  return <>
    <button type="button" className="link nur-breit fenster-knopf" onClick={() => auf(loc.pathname + loc.search)}><Icon name="fenster" size={16} />Zweites Fenster</button>
    <button type="button" className="link nur-breit fenster-knopf" onClick={() => auf('/checkin', EINGABE)}><Icon name="fenster" size={16} />3. Bildschirm: Eingabe</button>
  </>
}
