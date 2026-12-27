import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Modal } from './ui'
import { aufOptik, optik } from './lib/optik'
import { navAktiv } from './lib/design'
import { useRechte } from './Rechte'
import { seitenRecht } from './lib/rechte'
import { IM_AUFTRAG, KURZBEFEHLE, TASTEN, ziffernWaechter } from './lib/kurzbefehle'

const FELD = 'input, textarea, select, [contenteditable="true"]'
const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const WEITERE = [
  [`${mac ? '⌘' : 'Strg'} K`, 'Suchen, auch aus einem Eingabefeld heraus'], ['/', 'Suchen'],
  ['Esc', 'Eingabefeld verlassen, Fenster schließen oder Ziehen abbrechen'], ['Tab', 'Zum nächsten Knopf oder Feld'], ['Enter', 'Ausgewähltes öffnen'],
  ['Leertaste', 'Karte anheben, mit den Pfeiltasten verschieben, mit Enter ablegen'], ['?', 'Diese Liste'],
]
/** Fenster offen oder eine Karte wird gerade gezogen: dann gehören die Tasten dorthin */
const belegt = () => document.body.classList.contains('zieht') || !!document.querySelector('.modal-bg, .suche-bg, .zug-bild, [role="dialog"]')

/** Leiste unten am PC: Ziffer drücken oder anklicken. Lässt sich unter „Dieses Gerät“ abschalten */
export default function Kurzbefehle({ suchen }) {
  const [an, setAn] = useState(optik().leiste), [hilfe, setHilfe] = useState(false), [gedrueckt, setGedrueckt] = useState(null)
  const nav = useNavigate(), loc = useLocation(), darf = useRechte()
  useEffect(() => aufOptik((o) => setAn(o.leiste)), [])
  useEffect(() => setHilfe(false), [loc.pathname])
  const liste = KURZBEFEHLE.filter((b) => b.suche || darf(seitenRecht(b.ziel)))
  const leiste = useRef(), jetzt = useRef(); jetzt.current = (k) => {
    setGedrueckt(null)
    if (!/\d/.test(k)) {
      const such = () => !belegt() && [...document.querySelectorAll(`[data-taste="${k}"]`)].find((x) => x.getClientRects().length && !x.disabled)
      const hin = (x) => (x?.matches?.(FELD) ? (x.scrollIntoView({ block: 'center' }), x.focus(), true) : false)
      const ziel = such()
      if (!ziel || hin(ziel)) return
      ziel.click(); setTimeout(() => hin(such()))   // der Knopf war ein Reiter: erst öffnen, dann ins Feld darin
      return
    }
    const b = liste.find((x) => x.taste === k)
    if (b && !belegt()) b.suche ? suchen() : nav(b.ziel)
  }
  useEffect(() => {
    if (!an) return
    const w = ziffernWaechter((k) => jetzt.current(k), { tasten: TASTEN })
    const taste = (e) => {
      const frei = !e.defaultPrevented && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.(FELD) && !belegt()
        && leiste.current?.getClientRects().length > 0   // Leiste ausgeblendet (Handy, Check-in, Auto in der Halle): keine Ziffer führt heraus
      w.taste(e.key, e.timeStamp, frei)
      setGedrueckt(frei && /^[1-9]$/.test(e.key) ? e.key : null)
      if (e.key === 'Escape' && !e.defaultPrevented && !belegt() && e.target.matches?.(FELD)) e.target.blur()   // raus aus dem Feld, Text bleibt stehen
      if (frei && e.key === '?') { e.preventDefault(); setHilfe(true) }
    }
    const weg = () => { w.stopp(); setGedrueckt(null) }
    window.addEventListener('keydown', taste); window.addEventListener('pointerdown', weg)
    return () => { weg(); window.removeEventListener('keydown', taste); window.removeEventListener('pointerdown', weg) }
  }, [an])
  if (!an) return null
  const imAuftrag = /^\/auftraege\/./.test(loc.pathname)
  const aktiv = (b) => !b.suche && !b.ziel.includes('?') && navAktiv(loc.pathname, b.ziel)
  return (<>
    <nav ref={leiste} className="tasten" aria-label="Kurzbefehle">
      {liste.map((b) => {
        const p = { key: b.taste, className: gedrueckt === b.taste ? 'gedrueckt' : undefined, 'aria-keyshortcuts': b.taste }
        const inhalt = <><kbd aria-hidden="true">{b.taste}</kbd><span>{b.name}</span></>
        return b.suche ? <button type="button" {...p} onClick={suchen}>{inhalt}</button>
          : <Link to={b.ziel} {...p} aria-current={aktiv(b) ? 'page' : undefined}>{inhalt}</Link>
      })}
      <button type="button" className="tasten-hilfe" aria-label="Alle Kurzbefehle" aria-keyshortcuts="?" title="Alle Kurzbefehle" onClick={() => setHilfe(true)}><kbd aria-hidden="true">?</kbd></button>
    </nav>
    {hilfe && <Modal title="Kurzbefehle" onClose={() => setHilfe(false)}>
      <dl className="tasten-liste">
        {liste.map((b) => <div key={b.taste}><dt><kbd>{b.taste}</kbd></dt><dd>{b.name}</dd></div>)}
        {imAuftrag && IM_AUFTRAG.map(([k, name]) => <div key={k}><dt><kbd>{k.toUpperCase()}</kbd></dt><dd>{name}</dd></div>)}
        {WEITERE.map(([k, text]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{text}</dd></div>)}
      </dl>
      <p className="muted">Die Tasten wirken nur, wenn du gerade nicht in ein Feld schreibst. Mit Esc kommst du aus dem Feld heraus. Sie öffnen nur Seiten und ändern nichts. Abschalten kannst du sie unter „Optik“.</p>
    </Modal>}
  </>)
}
