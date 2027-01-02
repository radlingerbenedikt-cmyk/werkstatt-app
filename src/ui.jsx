import { Fragment, cloneElement, createContext, isValidElement, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ZeitpunktEin } from './ZeitEin'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import Icon from './Icon'
import { useFokus } from './useFokus'
import { useZurueck } from './useZurueck'
import { useEingaben } from './useEingaben'
import { tippSperre } from './lib/doppelt'

/* ---------- Daten laden ---------- */
/** behalten: Scheitert das Nachladen derselben Sache (Funkloch), bleibt der letzte Stand stehen, dazu steht der Fehler in error. Sagt der Server selbst nein (gelöscht, kein Recht), gilt das */
export function useLoad(fn, deps = [], { behalten } = {}) {
  const geladen = useRef(null)   // wofür der gezeigte Stand gilt
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let aktiv = true
    setState((s) => ({ ...s, loading: true }))
    fn()
      .then((data) => { if (aktiv) { geladen.current = deps; setState({ data, loading: false, error: null }) } })
      .catch((error) => aktiv && setState((s) => ({ data: behalten && !error?.code && geladen.current?.every((d, i) => d === deps[i]) ? s.data : null, loading: false, error })))
    return () => { aktiv = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  return { ...state, reload: () => setTick((t) => t + 1) }
}

/* ---------- Meldungen ---------- */
const ToastCtx = createContext(null)
/** Technische Netzwerkfehler in verständliches Deutsch übersetzen */
export function lesbar(t) {
  if (/Failed to fetch|NetworkError|Load failed|fetch failed|Network request failed|ERR_INTERNET/i.test(t)) {
    const test = typeof window !== 'undefined' && window.__werkstattOffline
    return test
      ? 'Der Offline-Test ist eingeschaltet – deshalb wird nichts gespeichert. Oben in der roten Leiste „Offline-Test beenden“ tippen.'
      : 'Keine Verbindung zum Server. Bitte Internet prüfen und nochmal versuchen.'
  }
  if (/werte_gueltig/.test(t)) return 'Eine Zahl oder ein Datum ist ungültig. Bitte die Eingabe prüfen.'
  if (/eingaben_gueltig/.test(t)) return 'Eine Eingabe ist ungültig: Text zu lang, Bildformat nicht erlaubt, Datum unmöglich oder unsichtbare Zeichen in der E-Mail-Adresse.'
  if (/update or delete on table .* violates foreign key/.test(t)) return 'Das wird an anderer Stelle noch verwendet und kann deshalb nicht gelöscht werden.'
  if (/violates foreign key/.test(t)) return 'Ein Eintrag, der dazugehört (z. B. Kunde oder Fahrzeug), wurde inzwischen gelöscht. Bitte Seite neu laden und neu auswählen.'
  if (/violates not-null constraint/.test(t)) return `${feldName(t.match(/column "(\w+)"/)?.[1])} fehlt. Bitte ausfüllen.`
  if (/violates check constraint/.test(t)) return `${feldName(t.match(/constraint "(\w+)"/)?.[1])}: Dieser Wert ist nicht möglich. Bitte die Eingabe prüfen.`
  if (/duplicate key value/.test(t)) return 'Das gibt es schon. Bitte die Liste neu laden und nachsehen.'
  if (/numeric field overflow|out of range for type/.test(t)) return 'Eine Zahl ist zu groß. Bitte das Komma prüfen.'
  if (/invalid input syntax for type|date\/time field value out of range/.test(t)) return 'Eine Zahl oder ein Datum ist ungültig. Bitte die Eingabe prüfen.'
  if (/firma_bewertung_link_https/.test(t)) return 'Der Bewertungslink muss mit https:// beginnen.'
  if (/firma_kunden_url_https/.test(t)) return 'Die Adresse der App muss mit https:// beginnen.'
  return t
}

/** Aus einem Spalten- oder Regelnamen der Datenbank das, was in der Maske steht. Unbekanntes wird nicht gezeigt */
const FELDNAMEN = [[/rabatt/, 'Rabatt'], [/menge/, 'Menge'], [/datum/, 'Datum'], [/selbstbeteiligung/, 'Selbstbeteiligung'], [/km_frei/, 'Freikilometer'], [/km/, 'km-Stand'], [/verlaengert|_bis|aktionstag_check/, 'Zeitraum (Ende muss nach dem Beginn liegen)'],
  [/raster/, 'Abstand der Termine'], [/plaetze/, 'Plätze'], [/preis|betrag|_netto|_brutto/, 'Betrag'], [/skonto/, 'Skonto'], [/name|titel|bezeichnung/, 'Name'], [/leistung/, 'Leistung'], [/kunde/, 'Kunde'], [/lagerplatz/, 'Lagerplatz']]
const feldName = (n) => FELDNAMEN.find(([r]) => r.test(n || ''))?.[1] || 'Eine Angabe'

export function ToastProvider({ children }) {
  const [items, setItems] = useState([])
  const add = useCallback((text, typ, zurueck, seit) => {
    const id = Math.random()
    setItems((x) => [...x.filter((i) => !(typ === 'ok' && i.typ === 'err' && i.zeit < seit)).filter((i) => (zurueck ? !i.zurueck : i.zurueck || i.text !== text)), { id, text, typ, zurueck, zeit: Date.now() }])   // Rückgängig nur für das Letzte; gleiche Meldung nur einmal, sonst stapelt sich „Gespeichert“ übers Handy
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), typ === 'err' || zurueck ? 8000 : 3000)
  }, [])
  // Rückgängig gehört zur Seite, auf der es passiert ist
  useEffect(() => {
    const weg = () => setItems((x) => (x.some((i) => i.zurueck) ? x.filter((i) => !i.zurueck) : x))
    window.addEventListener('hashchange', weg)
    return () => window.removeEventListener('hashchange', weg)
  }, [])
  const api = {
    /** t = Text oder { text, zurueck } mit einer Funktion, die den Schritt zurücknimmt. seit = Beginn der Aktion: Ältere Fehler sind damit erledigt, Fehler aus der Aktion selbst bleiben stehen */
    ok: (t, seit = 0) => add(t.text || t, 'ok', t.zurueck, seit),
    err: (e) => add(lesbar(e?.message || String(e)), 'err'),
  }
  return (
    <ToastCtx.Provider value={api}>
      {children}
      <div className="toasts">
        {items.map((i) => (
          <div key={i.id} className={`toast ${i.typ}`} role="status">{i.text}{i.zurueck && <button type="button" onClick={() => { setItems((x) => x.filter((y) => y.id !== i.id)); i.zurueck() }}>Rückgängig</button>}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  )
}
export const useToast = () => useContext(ToastCtx)

/** Wrappt eine async Aktion: Ladezustand + Fehlermeldung */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async (fn, okText) => {
    const frei = tippSperre(window.event)
    if (frei === false) return undefined   // zweimal schnell getippt
    let gut = false
    const seit = Date.now()
    setBusy(true)
    try {
      const r = await fn()
      gut = r !== false
      if (okText && r !== false) toast.ok(okText, seit)   // false = Rückfrage abgebrochen, nichts passiert
      return r
    } catch (e) {
      toast.err(e)
      return undefined
    } finally {
      frei?.(gut)
      setBusy(false)
    }
  }
  return [run, busy]
}

/* ---------- Rückfragen (statt window.confirm / prompt) ---------- */
const DialogCtx = createContext(null)
export function DialogProvider({ children }) {
  const [d, setD] = useState(null)
  const [wert, setWert] = useState('')
  const api = useMemo(() => ({
    confirm: (text, opt = {}) => new Promise((res) => setD({ text, opt, res, prompt: false })),
    prompt: (text, opt = {}) => new Promise((res) => { setWert(opt.value || ''); setD({ text, opt, res, prompt: true }) }),
    kontrolle: (punkte) => new Promise((res) => setD({ punkte, res })),
  }), [])
  const close = (v) => { d.res(v); setD(null) }
  const abbruch = () => close(d.prompt || d.punkte ? null : false)
  return (
    <DialogCtx.Provider value={api}>
      {children}
      {d?.punkte && <Kontrolle punkte={d.punkte} fertig={close} abbruch={abbruch} />}
      {d && !d.punkte && (
        <Modal title={d.opt.title || 'Bitte bestätigen'} onClose={abbruch} eingaben={false}
          footer={<>
            <Btn onClick={abbruch}>{d.opt.abbruch || 'Abbrechen'}</Btn>
            {d.opt.halten
              ? <HaltBtn className={d.opt.danger ? 'danger' : 'primary'} disabled={d.prompt && !wert.trim()} onHalten={() => close(d.prompt ? wert.trim() : true)}>{d.opt.ok || 'OK'}</HaltBtn>
              : <Btn variant={d.opt.danger ? 'danger' : 'primary'} disabled={d.prompt && !wert.trim()}
                onClick={() => close(d.prompt ? wert.trim() : true)}>{d.opt.ok || 'OK'}</Btn>}
          </>}>
          <p style={{ whiteSpace: 'pre-wrap', marginTop: 0 }}>{d.text}</p>
          {d.prompt && (
            <Field label={d.opt.label || 'Eingabe'}>
              <input autoFocus value={wert} onChange={(e) => setWert(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !d.opt.halten && wert.trim() && close(wert.trim())} />
            </Field>
          )}
        </Modal>
      )}
    </DialogCtx.Provider>
  )
}
/** Endkontrolle: jeder Punkt wird bewusst entschieden, nichts ist vorausgewählt */
function Kontrolle({ punkte, fertig, abbruch }) {
  const [stand, setStand] = useState({})
  const offen = punkte.filter((t) => !stand[t]).length
  const setzen = (t, s) => setStand((x) => ({ ...x, [t]: s }))
  return (
    <Modal title="Endkontrolle" onClose={abbruch} footer={<>
      <Btn onClick={abbruch}>Abbrechen</Btn>
      <Btn variant="primary" disabled={offen > 0} onClick={() => fertig(punkte.map((text) => ({ text, stand: stand[text] })))}>{offen ? `Noch ${offen} offen` : 'Auto ist fertig'}</Btn>
    </>}>
      <div className="kontrolle">{punkte.map((t) => <div key={t} role="group" aria-label={t}><span>{t}</span>
        {[['ok', '✓ Geprüft'], ['entfaellt', 'Entfällt']].map(([s, l]) => <button key={s} type="button" className={`btn ${s}`} aria-pressed={stand[t] === s} onClick={() => setzen(t, s)}>{l}</button>)}</div>)}</div>
      {offen > 0 && <button type="button" className="link" onClick={() => setStand((x) => ({ ...Object.fromEntries(punkte.map((t) => [t, 'entfaellt'])), ...x }))}>Alles Offene entfällt</button>}
    </Modal>
  )
}
/** halten: true = der Bestätigen-Knopf muss gehalten werden (nur für Unumkehrbares).
 *  { confirm(text, {ok, danger, title, halten}) → Promise<bool>, prompt(text, {label}) → Promise<string|null>, kontrolle(punkte) → Promise<[{text, stand}]|null> } */
export const useDialog = () => useContext(DialogCtx)

/* ---------- Layout ---------- */
/** Startbildschirm: Handy-Ansicht = Halle, sonst Übersicht */
export const startZiel = () => (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 820px)').matches ? '/halle' : '/')

export function StartKnopf() {
  const nav = useNavigate()
  const loc = useLocation()
  const ziel = startZiel()
  if (loc.pathname === ziel || loc.pathname === '/') return null
  return <button type="button" className="start-knopf" onClick={() => nav(ziel)} aria-label="Start: zum Startbildschirm">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>
    Start
  </button>
}

/** Lupe oben auf jeder Seite, nur am Handy: Am PC steht die Suche in der Seitenleiste */
export function SeitenLupe() {
  return <button type="button" className="seiten-lupe" aria-label="Alles durchsuchen" onClick={() => window.dispatchEvent(new Event('werkstatt-suche'))}><Icon name="suche" size={20} /></button>
}
export function Page({ title, sub, actions, back, children }) {
  const nav = useNavigate()
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <div className="page-nav"><StartKnopf />{back && <button type="button" className="link back" onClick={() => nav(back)}>← zurück</button>}</div>
          <h1>{title}</h1>
          {sub && <div className="sub">{sub}</div>}
        </div>
        <SeitenLupe />
        <div className="actions">{actions}</div>
      </div>
      {children}
    </div>
  )
}

export function Card({ title, actions, children, className = '' }) {
  return (
    <section className={`card ${className}`}>
      {(title || actions) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          <div className="actions">{actions}</div>
        </div>
      )}
      {children}
    </section>
  )
}

export function Btn({ variant = 'default', className = '', ...p }) {
  return <button className={`btn ${variant} ${className}`} {...p} />
}

const HALT_MS = 800
/** Knopf für Unumkehrbares: wirkt erst nach knapp einer Sekunde Halten (Maus, Finger, Leertaste, Eingabetaste).
 *  Bedienhilfen (Vorleser, Sprachsteuerung) können nicht halten: Ihr Klick kommt ohne Druck davor und gilt sofort. */
export function HaltBtn({ onHalten, className = '', disabled, ...p }) {
  const [haelt, setHaelt] = useState(false), [tipp, setTipp] = useState(null)
  const uhr = useRef(0), tippUhr = useRef(0), gedrueckt = useRef(false), taste = useRef(false)
  const stopp = () => { clearTimeout(uhr.current); uhr.current = 0; setHaelt(false) }
  useEffect(() => () => { clearTimeout(uhr.current); clearTimeout(tippUhr.current) }, [])
  useEffect(() => { if (disabled) stopp() }, [disabled])
  const seit = useRef(0)
  const fertig = () => { stopp(); navigator.vibrate?.(20); onHalten() }
  const start = (e) => {
    if (disabled || uhr.current) return
    seit.current = e.timeStamp
    setTipp(null); setHaelt(true)
    uhr.current = setTimeout(fertig, HALT_MS)
  }
  const los = (e, zeigen) => {
    if (!uhr.current) return
    // Hängt das Gerät, kommt das Loslassen vor der Uhr an. Es zählt, wie lange wirklich gehalten wurde.
    if (zeigen && !disabled && e.timeStamp - seit.current >= HALT_MS) return fertig()
    stopp()
    if (!zeigen) return
    const r = e.currentTarget.getBoundingClientRect()
    setTipp({ left: Math.min(Math.max(r.left + r.width / 2, 80), window.innerWidth - 80), top: Math.max(r.top - 8, 44) })
    clearTimeout(tippUhr.current); tippUhr.current = setTimeout(() => setTipp(null), 1800)
  }
  const istTaste = (e) => e.key === ' ' || e.key === 'Enter'
  return <>
    <button type="button" className={`btn halten ${haelt ? 'haelt' : ''} ${className}`} disabled={disabled} aria-description="Gedrückt halten" style={{ '--halten': `${HALT_MS}ms` }} {...p}
      onPointerDown={(e) => { if (e.button === 0 && e.isPrimary) { gedrueckt.current = true; start(e) } }}
      onPointerUp={(e) => los(e, true)} onPointerLeave={(e) => los(e)} onPointerCancel={(e) => los(e)}
      onKeyDown={(e) => { if (!istTaste(e)) return; e.preventDefault(); if (!e.repeat) { taste.current = true; start(e) } }}
      onKeyUp={(e) => { if (!istTaste(e)) return; e.preventDefault(); if (taste.current) los(e, true); taste.current = false }}
      onBlur={(e) => los(e)} onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (gedrueckt.current) { gedrueckt.current = false; return } if (!disabled) onHalten() }} />
    {tipp && createPortal(<div className="halt-tipp" role="status" style={tipp}>Gedrückt halten</div>, document.body)}
  </>
}

export function Badge({ color = 'grau', children }) {
  return <span className={`badge ${color}`}>{children}</span>
}

/** Kennzeichen als Nummernschild. Ohne Kennzeichen steht der Ersatztext schlicht da. */
export function Kennzeichen({ kz, ersatz = '–', groesse = 'klein' }) {
  return kz ? <span className={`kz ${groesse}`}>{kz}</span> : <span className="nr">{ersatz}</span>
}

/** Schild und Modell, für Listen */
export function FahrzeugZelle({ f }) {
  if (!f) return '–'
  const modell = [f.marke, f.modell].filter(Boolean).join(' ')
  return <span className="fz-zelle">{f.kennzeichen && <Kennzeichen kz={f.kennzeichen} />}{modell && <span>{modell}</span>}</span>
}

/** Seltene Aktionen: am Computer normal sichtbar, am Handy hinter einem Knopf */
/** Am Handy eingeklappt, am PC offen. immer: auch am PC eingeklappt */
export function WeitereAktionen({ children, immer }) {
  const [offen, setOffen] = useState(false)
  return <>
    <Btn className={`weitere-knopf ${immer ? 'immer' : ''}`} aria-expanded={offen} onClick={() => setOffen(!offen)}>{offen ? 'Weniger anzeigen' : 'Weitere Aktionen'}</Btn>
    <div className={`weitere ${offen ? 'offen' : ''} ${immer ? 'immer' : ''}`}>{children}</div>
  </>
}

/** Technische Datenbankmeldungen in verständlichen Text übersetzen */
export function fehlerText(e) {
  const msg = e?.message || String(e ?? '')
  if (e?.code === 'PGRST116' || /JSON object requested, multiple \(or no\) rows returned/i.test(msg)) {
    return 'Nicht gefunden: Der Eintrag existiert nicht (mehr). Vielleicht wurde er gelöscht oder der Link ist veraltet.'
  }
  const klar = lesbar(msg)
  return klar === msg ? 'Fehler: ' + msg : klar
}

/** Lange Listen zeigen zuerst nur die neuesten Einträge. Ohne diesen Hinweis sähe es so aus, als gäbe es nicht mehr. */
export function AeltereLaden({ anzahl, max, setMax, was }) {
  if (!anzahl || anzahl < max) return null
  return <div className="hinweis" style={{ marginTop: 12 }}>Hier stehen nur die neuesten {max} {was}. Suche und Summen beziehen sich nur darauf. <Btn onClick={() => setMax(max * 4)}>Ältere laden</Btn></div>
}

/** Sagt, welche Angaben wegen einer Störung fehlen (siehe lib/ladefehler.js) */
export function Luecken({ fehlt, nochmal }) {
  if (!fehlt?.length) return null
  return <div className="hinweis" role="alert">Konnte nicht geladen werden: {fehlt.join(', ')}. Die Anzeige ist unvollständig. {nochmal && <Btn onClick={nochmal}>Nochmal laden</Btn>}</div>
}

/** Knopf für abgebrochenes Laden. Kommt das Netz zurück, versucht es die Seite von selbst */
export function NeuVersuchen({ state }) {
  const neu = useRef(state.reload)
  useEffect(() => { neu.current = state.reload })
  useEffect(() => {
    const wieder = () => neu.current?.()
    window.addEventListener('online', wieder)
    return () => window.removeEventListener('online', wieder)
  }, [])
  return state.reload ? <Btn onClick={state.reload} disabled={state.loading}>{state.loading ? 'Lädt …' : 'Erneut versuchen'}</Btn> : null
}

export function Loading({ state }) {
  if (state.error) {
    const text = fehlerText(state.error)
    return <div className="fehler mit-knopf" role="alert"><span>{text}</span>{!text.startsWith('Nicht gefunden') && <NeuVersuchen state={state} />}</div>
  }
  if (state.loading && !state.data) return <div className="laden" role="status">Lädt …</div>
  return null
}

/* ---------- Formulare ---------- */
export function useForm(initial) {
  const [f, setF] = useState(initial)
  const set = (k) => (e) => {
    const v = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e
    setF((x) => ({ ...x, [k]: v }))
  }
  return [f, set, setF]
}

export function Field({ label, children, wide, hint }) {
  return (
    <label className={`field ${wide ? 'wide' : ''}`}>
      <span>{label}</span>
      {isValidElement(children) && (['input', 'select', 'textarea'].includes(children.type) || children.type.feld) && !children.props['aria-label'] && typeof label === 'string' && label.trim()
        ? cloneElement(children, { 'aria-label': label })
        : children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

/** Eingabefeld, an useForm gebunden */
export function In({ f, set, k, label, wide, hint, ...p }) {
  if (p.type === 'checkbox') {
    return (
      <label className={`field check ${wide ? 'wide' : ''}`}>
        <input type="checkbox" checked={!!f[k]} onChange={set(k)} {...p} />
        <span>{label}</span>
      </label>
    )
  }
  if (p.type === 'datetime-local') return <Field label={label} wide={wide} hint={hint}><ZeitpunktEin value={f[k] ?? ''} onChange={set(k)} aria-label={label} {...p} /></Field>
  if (p.pruefe) return <Geprueft f={f} set={set} k={k} label={label} wide={wide} hint={hint} {...p} />
  return (
    <Field label={label} wide={wide} hint={hint}>
      <input value={f[k] ?? ''} onChange={set(k)} aria-label={label} {...p} />
    </Field>
  )
}

/** Meldung direkt am Feld: nach dem Verlassen, beim Speichern und bei einem alten Wert, der schon nicht stimmt */
export function useFeldFehler(wert, pruefe) {
  const [zeigen, setZeigen] = useState(() => !!pruefe(wert))
  useEffect(() => { const an = () => setZeigen(true); window.addEventListener('felder-pruefen', an); return () => window.removeEventListener('felder-pruefen', an) }, [])
  return [zeigen ? pruefe(wert) : '', () => setZeigen(true)]
}
function Geprueft({ f, set, k, label, wide, hint, pruefe, onBlur, ...p }) {
  const [fehler, zeigen] = useFeldFehler(f[k], pruefe), id = useId()
  return (
    <Field label={label} wide={wide} hint={fehler ? '' : hint}>
      <input value={f[k] ?? ''} onChange={set(k)} aria-label={label} {...p} aria-invalid={fehler ? true : undefined} aria-describedby={fehler ? id : undefined} onBlur={(e) => { zeigen(); onBlur?.(e) }} />
      {fehler && <small id={id} className="fehler-text" role="alert">{fehler}</small>}
    </Field>
  )
}

export function Sel({ f, set, k, label, options, wide, leer }) {
  return (
    <Field label={label} wide={wide}>
      <select value={f[k] ?? ''} onChange={set(k)} aria-label={label}>
        {leer !== undefined && <option value="">{leer}</option>}
        {options.map((o) =>
          typeof o === 'string' ? <option key={o} value={o}>{o}</option>
            : <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Field>
  )
}

export function Txt({ f, set, k, label, rows = 3 }) {
  return (
    <Field label={label} wide>
      <textarea rows={rows} value={f[k] ?? ''} onChange={set(k)} aria-label={label} />
    </Field>
  )
}

/** Knopf unter langen Listen. Die Zahl der fehlenden Einträge steht immer dabei, es wird nichts verschwiegen */
export function MehrZeigen({ anzahl, zeigen, setZeigen, schritt = 50 }) {
  const rest = anzahl - zeigen
  if (rest <= 0) return null
  return <div className="mehr-zeigen"><Btn onClick={() => setZeigen(zeigen + schritt)}>{rest > schritt ? `Weitere ${schritt} zeigen (noch ${rest})` : rest === 1 ? 'Noch 1 zeigen' : `Restliche ${rest} zeigen`}</Btn></div>
}

/** Lange Liste ohne Tabelle: zuerst der Anfang, dann auf Knopfdruck mehr. Der Knopf nennt, wie viele noch kommen */
export function Stueckweise({ liste, erste = 20, als: Als = Fragment, children }) {
  const [zeigen, setZeigen] = useState(erste)
  return <><Als>{liste.slice(0, zeigen).map(children)}</Als><MehrZeigen anzahl={liste.length} zeigen={zeigen} setZeigen={setZeigen} /></>
}

/* ---------- Tabelle ---------- */
const ERSTE_ZEILEN = 30
/** kurz={15}: erst 15 Zeilen, der Rest auf Knopfdruck. handy an einer Spalte ('l1'…'l4' links, 'r1'…'r4' rechts, 'unten' über die ganze Breite, 'weg') zeigt die Tabelle am Handy als Karten statt abgeschnitten */
export function Table({ cols, rows, onRow, empty = 'Keine Einträge', foot, zeile, art, kurz: erste }) {
  const [zeigen, setZeigen] = useState(erste || ERSTE_ZEILEN), [ord, setOrd] = useState(null)   // ord: angetippte Überschrift, nur bei Spalten mit sort
  // Nur Übersichten, aus denen man eine Zeile öffnet, werden gekürzt. Positionen und Listen zum Ausfüllen stehen immer ganz da
  const kurz = !!erste || (!!onRow && !art && !foot)
  const karten = cols.some((c) => c.handy)
  const beschriftet = !karten && !art && cols.length > 3   // lange Tabelle ohne eigene Handy-Anordnung: am Handy jede Angabe mit Überschrift
  if (!rows) return null
  const nach = ord && cols.find((c) => c.key === ord.key)?.sort
  if (nach) rows = [...rows].sort((a, b) => String(nach(a) ?? '').localeCompare(String(nach(b) ?? ''), 'de', { numeric: true, sensitivity: 'base' }) * ord.r)
  return <>
    <div className={`table-wrap ${karten ? 'karten' : beschriftet ? 'beschriftet' : art || ''}`} tabIndex={onRow && rows.length ? undefined : 0}>
      <table>
        <thead>
          <tr>{cols.map((c) => <th key={c.key || c.label} className={[c.align, art && `f-${c.key}`].filter(Boolean).join(' ') || undefined} aria-sort={ord?.key === c.key ? (ord.r > 0 ? 'ascending' : 'descending') : undefined}>{c.sort ? <button type="button" className="link sortieren" onClick={() => setOrd((o) => ({ key: c.key, r: (o || { key: 'anzeigename', r: 1 }).key === c.key ? -(o?.r || 1) : 1 }))}>{c.label}{(ord || { key: c.start ? c.key : '' }).key === c.key ? (ord?.r < 0 ? ' ▼' : ' ▲') : ''}</button> : c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr><td colSpan={cols.length} className="leer">{empty}</td></tr>
          )}
          {(kurz ? rows.slice(0, zeigen) : rows).map((r, i) => (
            <tr key={r.id ?? i} {...zeile?.(r)} onClick={onRow ? () => onRow(r) : undefined} tabIndex={onRow ? 0 : undefined}
              onKeyDown={onRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r) } : undefined} className={[onRow && 'klick', zeile?.(r).className].filter(Boolean).join(' ')}>
              {cols.map((c) => (
                <td key={c.key || c.label} data-label={(beschriftet || art) && c.label ? c.label : undefined} className={[c.align, c.handy && `h-${c.handy}`, art && `f-${c.key}`].filter(Boolean).join(' ') || undefined}>
                  {beschriftet ? <div className="zelle">{c.render ? c.render(r) : r[c.key]}</div> : c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {foot && <tfoot>{foot}</tfoot>}
      </table>
    </div>
    {kurz && <MehrZeigen anzahl={rows.length} zeigen={zeigen} setZeigen={setZeigen} />}
  </>
}

/* ---------- Modal ---------- */
/** Esc, ✕, Klick daneben und die Zurück-Taste fragen nach, wenn Getipptes verloren ginge. „Abbrechen“ im Fuß fragt nicht.
 *  eingaben: true = es gibt etwas zu verlieren, das kein Textfeld ist (Unterschrift, Kreuze); false = nie fragen */
export function Modal({ title, onClose, children, footer, wide, eingaben }) {
  const grund = useRef(), box = useRef(), fragt = useRef(false), dialog = useDialog()
  const getippt = useEingaben(box)
  const zu = async () => {
    if (fragt.current) return
    if (eingaben === false || !dialog || !(eingaben || getippt.offen())) return onClose()
    fragt.current = true
    try { if (await dialog.confirm('Deine Eingaben in diesem Fenster sind noch nicht gespeichert. Trotzdem schließen?', { title: 'Eingaben verwerfen?', ok: 'Verwerfen', abbruch: 'Weiter bearbeiten', danger: true })) onClose() }
    finally { fragt.current = false }
  }
  const zuRef = useRef(zu); zuRef.current = zu
  useFokus(box)
  useZurueck(zu)
  useEffect(() => {
    // Liegen zwei Dialoge übereinander, schließt Esc nur den obersten
    const h = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented || [...document.querySelectorAll('.modal-bg')].at(-1) !== grund.current) return
      e.preventDefault(); zuRef.current()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [])
  return (
    <div className="modal-bg" ref={grund} onMouseDown={(e) => e.target === e.currentTarget && zu()}>
      <div ref={box} onInputCapture={getippt.onInputCapture} tabIndex={-1} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          {title && <h2>{title}</h2>}
          <button className="link" onClick={zu} aria-label="Schließen">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

/* ---------- Suchfeld mit Vorschlägen ---------- */
export function SearchSelect({ kuerzel, label, placeholder = 'Suchen …', search, render, onSelect, value, autoFocus }) {
  const [term, setTerm] = useState('')
  const [list, setList] = useState([])
  const [offen, setOffen] = useState(false)
  const [gestoert, setGestoert] = useState(null)   // sonst sähe eine Störung aus wie „gibt es nicht“
  const [aktiv, setAktiv] = useState(-1)       // mit den Pfeiltasten gewählter Vorschlag
  const timer = useRef(), zu = useRef(), stand = useRef(null), vor = useRef(false)   // stand: wonach die gezeigte Liste gesucht ist
  const inputRef = useRef(), listeRef = useRef(), id = useId()
  useEffect(() => {
    clearTimeout(timer.current)
    if (!offen) return
    let gilt = true
    const da = (l, fehler) => {
      if (!gilt) return   // langsame Antwort auf eine ältere Eingabe
      setList(l); setAktiv(vor.current && l.length ? 0 : -1); setGestoert(fehler)
      stand.current = term; vor.current = false
    }
    timer.current = setTimeout(() => { search(term).then((l) => da(l, null)).catch((e) => da([], lesbar(e?.message || String(e)))) }, 200)
    return () => { gilt = false; clearTimeout(timer.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, offen])
  const waehlen = (x) => { onSelect(x); setOffen(false); setTerm(''); setAktiv(-1) }
  const taste = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!offen) return setOffen(true)
      if (stand.current !== term) { vor.current = e.key === 'ArrowDown'; return }   // Liste gehört noch zur alten Eingabe: sonst wäre der falsche Kunde gewählt
      if (!list.length) return
      const n = e.key === 'ArrowDown' ? (aktiv + 1) % list.length : (aktiv <= 0 ? list.length : aktiv) - 1
      setAktiv(n)
      listeRef.current?.children[n]?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter' && offen && list[aktiv]) { e.preventDefault(); waehlen(list[aktiv]) }
    else if (e.key === 'Escape' && offen && aktiv >= 0) { e.preventDefault(); setAktiv(-1) }   // erst die Auswahl verlassen, dann den Dialog
  }
  return (
    <Field label={label}>
      <div className="search-select">
        <input
          role="combobox"
          aria-expanded={offen && list.length > 0}
          aria-controls={id}
          aria-autocomplete="list"
          aria-activedescendant={offen && aktiv >= 0 ? `${id}-${aktiv}` : undefined}
          autoComplete="off"
          onKeyDown={taste}
          ref={inputRef}
          aria-label={label}
          value={offen ? term : value ? render(value) : term}
          data-taste={kuerzel} placeholder={value ? render(value) : placeholder}
          autoFocus={autoFocus}
          onFocus={() => { clearTimeout(zu.current); setOffen(true); setTerm('') }}
          onBlur={() => { zu.current = setTimeout(() => setOffen(false), 150) }}
          onChange={(e) => { setTerm(offen ? e.target.value : e.nativeEvent.data || ''); setOffen(true); setAktiv(-1); vor.current = false }}
        />
        {offen && gestoert && <div className="fehler" role="alert">Suche gestört. {gestoert}</div>}
        {offen && list.length > 0 && (
          <ul role="listbox" id={id} ref={listeRef} aria-label={label}>
            {list.map((x, i) => (
              <li key={x._key || x.id} id={`${id}-${i}`} role="option" aria-selected={i === aktiv} className={i === aktiv ? 'an' : ''} onMouseDown={(e) => {
                e.preventDefault()
                waehlen(x)
                inputRef.current?.blur()
              }}>{render(x)}</li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  )
}

export function Stat({ label, value, sub, color }) {
  return (
    <div className={`stat ${color || ''}`}>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}
