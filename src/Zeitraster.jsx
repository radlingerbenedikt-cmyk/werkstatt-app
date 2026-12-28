import { useEffect, useRef, useState } from 'react'
import { uhr } from './lib/format'
import { bahnen, minutenAmTag, tagStart } from './lib/kalender'
import { klickSchlucken } from './lib/ziehen'
import { TeilePunkt } from './TeileAmpel'

export const PPM = 1.3 // Pixel je Minute
export const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`
export const minuten = (t) => { const [h, m] = String(t || '0:0').split(':').map(Number); return h * 60 + m }
export const istHeute = (t) => tagStart(t).getTime() === tagStart(new Date()).getTime()
const STATUS_FARBE = { angenommen: 'var(--info)', in_arbeit: 'var(--accent)', fertig: 'var(--ok)', abgerechnet: 'var(--faint)' }
export const STATUS_TEXT = { angenommen: 'geplant', in_arbeit: 'in Arbeit', fertig: 'fertig', abgerechnet: 'abgerechnet' }

/**
 * Stundenraster mit beliebigen Spalten: im Bühnenplan je Platz eine, in der Woche je Tag eine.
 * spalten = [{ ziel, kopf, tag, zeiten, heute, auftraege, anfragen, zu }], hier = { ziel, von, bis } zeigt, wo der gezogene Termin landet.
 */
export default function Zeitraster({ spalten, fenster, raster, konflikte, zug, ziehen, hier, frisch, onDauer, onTermin, onAnfrage, onGoogle, onLeer, breite, name, teile }) {
  const rahmen = useRef()
  const heute = spalten.findIndex((s) => s.rollHierher)
  // Am Handy passt nicht alles nebeneinander: mit dem heutigen Tag beginnen
  useEffect(() => { const r = rahmen.current, k = r?.querySelectorAll('.plan-kopfzeile > div')[heute + 1]; if (heute > 0 && k && r.scrollWidth > r.clientWidth) r.scrollLeft = k.offsetLeft - 48 }, [heute, spalten[0]?.ziel])
  const lage = (t, dauer) => { const von = minutenAmTag(new Date(t)); return { von, bis: von + Number(dauer || 60) } }
  return (
    <div className="plan-raster card" data-rollt ref={rahmen} role="group" aria-label={name} style={{ '--spalten': spalten.length, ...(breite ? { '--breite': breite } : {}) }}>
      <div className="plan-kopfzeile"><div />{spalten.map((s) => <div key={s.ziel} className={s.heute ? 'heute' : ''}>{s.kopf}</div>)}</div>
      <div className="plan-koerper" style={{ height: (fenster[1] - fenster[0]) * PPM }}>
        <div className="plan-zeiten">
          {Array.from({ length: (fenster[1] - fenster[0]) / 60 + 1 }, (_, i) => <span key={i} style={{ top: i * 60 * PPM }}>{hm(fenster[0] + i * 60)}</span>)}
        </div>
        {spalten.map((s) => {
          const fremd = (s.fremd || []).map((e) => { const a = minutenAmTag(e.zeit); return { e, id: e.schluessel, von: a, bis: a + Math.max(15, (e.ende - e.zeit) / 60000) } })
          const plaetze = bahnen([...fremd, ...s.auftraege.map((a) => ({ id: a.id, ...lage(a.termin, a.dauer_min) })), ...s.anfragen.map((t) => ({ id: t.id, ...lage(t.start, t.dauer_min) }))])
          const x = (id) => { const [i, n] = plaetze[id]; return n > 1 ? { left: `calc(${(100 * i) / n}% + 3px)`, right: `calc(${(100 * (n - 1 - i)) / n}% + 2px)` } : {} }
          return (
            <div key={s.ziel} data-ziel={s.zu ? undefined : s.ziel} className={`plan-spalte ${s.zu ? 'anfragen' : zug ? 'ziel' : ''} ${zug?.ziel?.id === s.ziel ? 'ueber' : ''}`}
              onClick={(e) => {
                if (e.target !== e.currentTarget || s.zu) return
                onLeer(s, fenster[0] + Math.floor(((e.clientY - e.currentTarget.getBoundingClientRect().top) / PPM) / raster) * raster)
              }}>
              {Array.from({ length: (fenster[1] - fenster[0]) / 60 }, (_, i) => <i key={i} className="plan-linie" style={{ top: i * 60 * PPM }} />)}
              {s.zeiten && <i className="plan-zu" style={{ top: 0, height: Math.max(0, minuten(s.zeiten[0]) - fenster[0]) * PPM }} />}
              {s.zeiten && <i className="plan-zu" style={{ top: (minuten(s.zeiten[1]) - fenster[0]) * PPM, bottom: 0 }} />}
              {s.geschlossen && <i className="plan-zu" style={{ top: 0, bottom: 0 }} />}
              {s.auftraege.map((a) => <Block key={a.id} a={a} teile={teile?.get(a.id)} fenster={fenster} konflikt={konflikte.has(a.id)} weg={zug?.id === a.id} frisch={frisch === a.id} ziehen={ziehen}
                raster={raster} lage={x(a.id)} platz={s.platz?.(a)} onDauer={(m) => onDauer(a, m)} onClick={() => onTermin(a)} />)}
              {s.anfragen.map((t) => (
                <button key={t.id} className={`plan-block anfrage ziehbar ${zug?.id === `anfrage:${t.id}` ? 'weg' : ''}`} style={{ top: (minutenAmTag(new Date(t.start)) - fenster[0]) * PPM, height: Math.max(26, t.dauer_min * PPM - 2), ...x(t.id) }}
                  onPointerDown={(e) => ziehen(e, `anfrage:${t.id}`, t.kennzeichen || t.name)} onClick={() => onAnfrage(t)}>
                  <b>{t.kennzeichen || t.name}</b><span>{uhr(t.start)} · {t.leistung}</span>
                </button>
              ))}
              {fremd.map(({ e, id, von, bis }) => {   // nur ansehen: Geändert wird in Google
                const oben = Math.max(von, fenster[0]), unten = Math.min(bis, fenster[1])
                return unten > oben && <button key={id} type="button" className="plan-block google" style={{ top: (oben - fenster[0]) * PPM, height: Math.max(26, (unten - oben) * PPM - 2), ...x(id) }} onClick={() => onGoogle(e)}
                  title={`Google Kalender: ${e.titel}`}><b>{e.titel}</b><span>{uhr(e.zeit)}{e.sub && ` · ${e.sub}`}</span></button>
              })}
              {hier?.ziel === s.ziel && <div className="plan-hier" style={{ top: (hier.von - fenster[0]) * PPM, height: Math.max(26, (hier.bis - hier.von) * PPM - 2) }}><b>{hm(hier.von)}–{hm(hier.bis)}</b></div>}
              {s.heute && <JetztLinie fenster={fenster} />}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function JetztLinie({ fenster }) {
  const [jetzt, setJetzt] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setJetzt(new Date()), 60000); return () => clearInterval(t) }, [])
  const m = minutenAmTag(jetzt)
  if (m < fenster[0] || m > fenster[1]) return null
  return <i className="plan-jetzt" style={{ top: (m - fenster[0]) * PPM }} />
}

function Block({ a, teile, fenster, konflikt, weg, frisch, ziehen, raster, lage, platz, onDauer, onClick }) {
  const s = new Date(a.termin), frei = a.status !== 'abgerechnet'
  const [dauer, setDauer] = useState(null)      // während am unteren Rand gezogen wird
  const min = dauer ?? a.dauer_min
  const top = (minutenAmTag(s) - fenster[0]) * PPM
  const h = Math.max(26, min * PPM - 2)
  /** Unteren Rand ziehen: Arbeit länger oder kürzer einplanen (nur Maus, sonst antippen und Dauer eintragen) */
  const amRand = (e) => {
    if (e.button > 0) return
    e.preventDefault()
    const y0 = e.clientY
    let neu = a.dauer_min
    const move = (ev) => { neu = Math.min(720, Math.max(raster, Math.round((a.dauer_min + (ev.clientY - y0) / PPM) / raster) * raster)); setDauer(neu) }
    const weg = () => { ['pointermove', 'pointerup', 'pointercancel', 'keydown'].forEach((n) => window.removeEventListener(n, { pointermove: move, pointerup: ende, pointercancel: weg, keydown: esc }[n])); setDauer(null) }
    const ende = () => { klickSchlucken(); const y = neu; weg(); if (y !== a.dauer_min) onDauer(y) }
    const esc = (ev) => ev.key === 'Escape' && weg()
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', ende); window.addEventListener('pointercancel', weg); window.addEventListener('keydown', esc)
  }
  return (
    <>
      <button className={`plan-block ${konflikt ? 'konflikt' : ''} status-${a.status} ${frei ? 'ziehbar' : ''} ${weg ? 'weg' : ''} ${frisch ? 'frisch' : ''}`} style={{ top, height: h, borderLeftColor: STATUS_FARBE[a.status], ...lage }}
        onPointerDown={frei ? (e) => ziehen(e, a.id, a.fahrzeug?.kennzeichen || a.auftragsnr) : undefined} onClick={onClick}
        title={`${a.auftragsnr} · ${a.kunde?.anzeigename || ''} · ${a.kundenwunsch || ''}`}>
        <b>{a.fahrzeug?.kennzeichen || a.kunde?.anzeigename}{a.aktionstag_id ? ' ★' : ''}{a.quelle === 'online' ? ' 🌐' : ''}<TeilePunkt t={teile} kurz /></b>
        <span>{uhr(a.termin)}–{uhr(new Date(s.getTime() + min * 60000))} · {platz || STATUS_TEXT[a.status]}</span>
        {h > 50 && <span className="muted">{(a.kundenwunsch || '').split('\n')[0].slice(0, 50)}</span>}
      </button>
      {frei && <span className="plan-rand" style={{ top: top + h - 7, ...lage }} onPointerDown={amRand} title="Ziehen: länger oder kürzer" aria-hidden="true" />}
    </>
  )
}
