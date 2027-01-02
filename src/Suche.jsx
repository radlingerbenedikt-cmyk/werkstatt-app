import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase, q } from './supabase'
import Icon from './Icon'
import { useFokus } from './useFokus'
import { useZurueck } from './useZurueck'
import { datum, eur } from './lib/format'
import { mitLuecken } from './lib/ladefehler'
import { sucheArtikel, sucheFahrzeuge, sucheKunden } from './lib/daten'
import { GROB, kern, passt, sauber, sucheIn } from './lib/suchtext'

/**
 * Globale Suche (Strg+K oder /): Kunden, Kennzeichen/FIN, Aufträge, Rechnungen, Artikel.
 * Pfeiltasten + Enter, Esc schließt.
 */

async function suchen(t) {
  const s = sauber(t)
  if (s.length < 2) return { liste: [], fehlt: [] }
  const [holen, fehlt] = mitLuecken()
  const nr = (l, feld) => l.filter((x) => passt(s, [x[feld]])).slice(0, 4)
  const [kunden, fahrzeuge, auftraege, rechnungen, artikel] = await Promise.all([
    holen(sucheKunden(s, 6, '*', { auchAlte: true }), [], 'Kunden'),
    kern(s).length >= 3 ? holen(sucheFahrzeuge(s, { felder: 'id, kennzeichen, fin, marke, modell, aktiv, kunde_id, kunde(anzeigename)', auchAlte: true, max: 6 }), [], 'Fahrzeuge') : [],
    /\d/.test(s) ? holen(q(sucheIn(supabase.from('auftrag').select('id, auftragsnr, status, kundenwunsch, kunde(anzeigename)'), s, ['auftragsnr'], { nummern: ['auftragsnr'] }).order('annahme_am', { ascending: false }).limit(GROB)).then((l) => nr(l, 'auftragsnr')), [], 'Aufträge') : [],
    /\d/.test(s) ? holen(q(sucheIn(supabase.from('rechnung').select('id, rechnungsnr, rechnungsdatum, summe_brutto, kunde_snapshot'), s, ['rechnungsnr'], { nummern: ['rechnungsnr'] }).order('rechnungsdatum', { ascending: false }).limit(GROB)).then((l) => nr(l, 'rechnungsnr')), [], 'Rechnungen') : [],
    holen(sucheArtikel(s).then((l) => l.slice(0, 5)), [], 'Artikel'),
  ])
  return { fehlt, liste: [
    ...fahrzeuge.map((f) => ({ key: 'f' + f.id, icon: 'auftrag', titel: f.kennzeichen, info: [f.marke, f.modell].filter(Boolean).join(' ') + (f.kunde ? ` · ${f.kunde.anzeigename}` : '') + (f.aktiv === false ? ' · stillgelegt' : ''), gruppe: 'Fahrzeuge', ziel: `/kunden/${f.kunde_id}` })),
    ...kunden.map((k) => ({ key: 'k' + k.id, icon: 'kunden', titel: k.anzeigename, info: [k.aktiv === false && 'stillgelegt', k.kundennr, k.ort, k.mobil || k.telefon].filter(Boolean).join(' · '), gruppe: 'Kunden', ziel: `/kunden/${k.id}` })),
    ...auftraege.map((a) => ({ key: 'a' + a.id, icon: 'auftrag', titel: a.auftragsnr, info: `${a.kunde?.anzeigename || ''} · ${(a.kundenwunsch || '').slice(0, 40)}`, gruppe: 'Aufträge', ziel: `/auftraege/${a.id}` })),
    ...rechnungen.map((r) => ({ key: 'r' + r.id, icon: 'rechnung', titel: r.rechnungsnr, info: `${r.kunde_snapshot?.anzeigename || ''} · ${datum(r.rechnungsdatum)} · ${eur(r.summe_brutto)}`, gruppe: 'Rechnungen', ziel: `/rechnungen/${r.id}` })),
    ...artikel.map((x) => ({ key: 'x' + x.id, icon: 'artikel', titel: x.bezeichnung, info: x.artikelnr, gruppe: 'Artikel', ziel: `/artikel?suche=${encodeURIComponent(x.artikelnr)}` })),
  ] }
}

export function useSucheTaste(oeffnen) {
  useEffect(() => {
    const h = (e) => {
      const tippt = /input|textarea|select/i.test(e.target.tagName) || e.target.isContentEditable
      if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !tippt)) { e.preventDefault(); oeffnen() }
    }
    window.addEventListener('keydown', h); window.addEventListener('werkstatt-suche', oeffnen)
    return () => { window.removeEventListener('keydown', h); window.removeEventListener('werkstatt-suche', oeffnen) }
  }, [oeffnen])
}

export function SucheKnopf({ onClick, kompakt }) {
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
  return (
    <button type="button" className={`suche-knopf ${kompakt ? 'kompakt' : ''}`} onClick={onClick}>
      <Icon name="suche" size={17} /><span>Suchen …</span>{!kompakt && <kbd>{mac ? '⌘' : 'Strg'} K</kbd>}
    </button>
  )
}

export default function Suche({ onClose }) {
  const nav = useNavigate()
  const [t, setT] = useState('')
  const [liste, setListe] = useState([])
  const [fehlt, setFehlt] = useState([])
  const [laedt, setLaedt] = useState(false)
  const [i, setI] = useState(0)
  const nr = useRef(0), box = useRef()
  useFokus(box)
  useZurueck(onClose)
  useEffect(() => {
    const meine = ++nr.current
    if (sauber(t).length < 2) { setListe([]); setFehlt([]); return }
    setLaedt(true)
    const timer = setTimeout(() => suchen(t).then((r) => { if (meine === nr.current) { setListe(r.liste); setFehlt(r.fehlt); setI(0); setLaedt(false) } }), 180)
    return () => clearTimeout(timer)
  }, [t])
  const gehe = (x) => { if (!x) return; onClose(); nav(x.ziel) }
  const taste = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(x + 1, liste.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(x - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); gehe(liste[i]) }
  }
  let letzteGruppe = null
  return (
    <div className="modal-bg suche-bg" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} tabIndex={-1} className="suche-box" role="dialog" aria-modal="true" aria-label="Suche" onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); onClose() } }}>
        <div className="suche-feld">
          <Icon name="suche" size={20} />
          <input autoFocus value={t} onChange={(e) => setT(e.target.value)} onKeyDown={taste} placeholder="Kennzeichen, Kunde, Telefon, Rechnungs- oder Auftragsnr., Artikel …" aria-label="Suchbegriff" />
          <button className="btn small ghost" onClick={onClose}>Esc</button>
        </div>
        <div className="suche-liste">
          {sauber(t).length < 2 && <div className="muted suche-tipp">Tipp: „RO MM 123“, „Mustermann“, „0170“, „RE-2026-00812“, „5W-30“</div>}
          {sauber(t).length >= 2 && !laedt && fehlt.length > 0 && <div className="fehler" role="alert">Suche gestört: {fehlt.join(', ')} nicht durchsucht. Bitte nochmal versuchen, bevor du etwas neu anlegst.</div>}
          {sauber(t).length >= 2 && !laedt && !liste.length && !fehlt.length && <div className="muted suche-tipp">Nichts gefunden.</div>}
          {liste.map((x, k) => {
            const kopf = x.gruppe !== letzteGruppe ? (letzteGruppe = x.gruppe) : null
            return (
              <div key={x.key}>
                {kopf && <div className="suche-gruppe">{kopf}</div>}
                <button className={`suche-treffer ${k === i ? 'an' : ''}`} onMouseEnter={() => setI(k)} onClick={() => gehe(x)}>
                  <Icon name={x.icon} size={18} /><span><b>{x.titel}</b><small>{x.info}</small></span>
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
