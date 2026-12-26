import ScanAnbieter from './ScanAnbieter'
import { StempelLeiste } from './Stempel'
import { KeinRecht, useRechte } from './Rechte'
import { seitenRecht } from './lib/rechte'
import { navAktiv, navFiltern } from './lib/design'
import { useTagWechsel } from './useTagWechsel'
import { Suspense, lazy, Fragment, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { url, anonKey, supabase, devJwt, demoMode, rueckkehr } from './supabase'
import { authRisiken } from './lib/sicherheitscheck'
import { Btn, useAction, useDialog } from './ui'
import { mitCache, simuliert, setSimuliert, offlineScope, setOfflineScope } from './lib/offline'
import { geraetAufraeumen } from './lib/aufraeumen'
import Icon, { ThemeSchalter } from './Icon'
import BetraegeKnopf from './BetraegeKnopf'
import { FensterKnopf, FensterVerbindung } from './Fenster'
import { useTeamLaden } from './Team'
import { autorName } from './lib/team'
import { useFokus } from './useFokus'
import { seiteGeoeffnet } from './lib/optik'
import { useZurueck } from './useZurueck'
import { ladeFirma } from './lib/daten'
import DemoLeiste from './DemoLeiste'
import Absturz from './Absturz'
import { PasswortNeu } from './Passwort'
import { fehlerSenden, startMelden } from './lib/fehlerprotokoll'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Kunden, { KundeDetail } from './pages/Kunden'
import Auftraege, { AuftragDetail } from './pages/Auftraege'
import Rechnungen, { RechnungDetail } from './pages/Rechnungen'
import Halle, { HalleAuftrag } from './pages/Halle'
import Leitstand from './pages/Leitstand'
import CheckIn from './pages/CheckIn'
import Plan from './pages/Plan'
import Kurzbefehle from './Kurzbefehle'
import Suche, { SucheKnopf, useSucheTaste } from './Suche'
import { MeldungenWaechter, OfflineLeiste } from './Meldungen'
import { AnmeldungBestaetigen, ZweiFaktorSperre } from './ZweiFaktor'
import { aktivMerken, leerlaufAbgelaufen } from './lib/leerlauf'
import { useZugang, Gesperrt, NichtFreigeschaltet } from './ZugangWache'
import Chat from './pages/Chat'
import { useNeues, zahlFuer, zahlText } from './lib/neues'

const MobilePro = lazy(() => import('./pages/MobilePro'))
const Artikel = lazy(() => import('./pages/Artikel'))
const Fahrzeughistorie = lazy(() => import('./pages/Fahrzeughistorie'))
const Lieferanten = lazy(() => import('./pages/Lieferanten'))
const Wareneingaenge = lazy(() => import('./pages/Wareneingang'))
const Vorgaenge = lazy(() => import('./pages/Vorgaenge'))
const Tickets = lazy(() => import('./pages/Tickets'))
const Scannen = lazy(() => import('./pages/Scannen'))
const Stempeluhr = lazy(() => import('./pages/Stempeluhr'))
const Neues = lazy(() => import('./pages/Neues'))
const Leihwagen = lazy(() => import('./pages/Leihwagen'))
const Datenschutz = lazy(() => import('./pages/Datenschutz'))
const Impressum = lazy(() => import('./pages/Rechtliches').then((m) => ({ default: m.Impressum })))
const Widerruf = lazy(() => import('./pages/Rechtliches').then((m) => ({ default: m.Widerruf })))
const Datenschutzhinweis = lazy(() => import('./pages/Datenschutzhinweis'))
const Dokumente = lazy(() => import('./pages/Dokumente'))
const TeileZuordnen = lazy(() => import('./pages/TeileZuordnen'))
const WareneingangDetail = lazy(() => import('./pages/Wareneingang').then(m => ({ default: m.WareneingangDetail })))
const Bank = lazy(() => import('./pages/Bank'))
const Reifenhotel = lazy(() => import('./pages/Reifenhotel'))
const Kooperation = lazy(() => import('./pages/Kooperation'))
const HuAbrechnung = lazy(() => import('./pages/HuAbrechnung'))
const Freigabe = lazy(() => import('./pages/Freigabe'))
const Mahnwesen = lazy(() => import('./pages/Mahnwesen'))
const Nachkalkulation = lazy(() => import('./pages/Nachkalkulation'))
const Termin = lazy(() => import('./pages/Termin'))
const Bestellungen = lazy(() => import('./pages/Bestellungen'))
const Retouren = lazy(() => import('./pages/Retouren'))
const BestellungDetail = lazy(() => import('./pages/Bestellungen').then(m => ({ default: m.BestellungDetail })))
const Pakete = lazy(() => import('./pages/Pakete'))
const Kundenbindung = lazy(() => import('./pages/Kundenbindung'))
const Portal = lazy(() => import('./pages/Portal'))
const Inventuren = lazy(() => import('./pages/Inventur'))
const InventurDetail = lazy(() => import('./pages/Inventur').then(m => ({ default: m.InventurDetail })))
const Posteingang = lazy(() => import('./pages/Posteingang'))
const Einstellungen = lazy(() => import('./pages/Einstellungen'))
const NichtGefunden = lazy(() => import('./pages/NichtGefunden'))
const Steuerberater = lazy(() => import('./pages/Steuerberater'))
const Datenuebernahme = lazy(() => import('./pages/Datenuebernahme'))

/** Erinnert Chefs auf jeder Seite, solange die Notsperre an ist */
function NotsperreHinweis() {
  const [an, setAn] = useState(false)
  useEffect(() => {
    if (demoMode || devJwt) return
    let lebt = true
    const sehen = () => supabase.rpc('zugang_ich').then(({ data }) => lebt && setAn(data?.notsperre === true), () => {})
    sehen()
    window.addEventListener('werkstatt-notsperre', sehen)
    return () => { lebt = false; window.removeEventListener('werkstatt-notsperre', sehen) }
  }, [])
  return an ? <div className="fehler" role="alert" style={{ margin: '12px 28px 0' }}><strong>Notsperre ist an.</strong> Mitarbeiter und Kunden kommen gerade nicht hinein. <a href="#/einstellungen?b=sicherheit">Aufheben unter Einstellungen → Zugänge</a></div> : null
}

/** Warnt, wenn das Supabase-Projekt Selbstregistrierung oder anonyme Anmeldung erlaubt */
function SicherheitsWarnung() {
  const [probleme, setProbleme] = useState([])
  useEffect(() => {
    if (demoMode || devJwt) return
    let aktiv = true
    authRisiken(url, anonKey).then((p) => { if (aktiv && p) setProbleme(p) })
    return () => { aktiv = false }
  }, [])
  if (!probleme.length) return null
  return (
    <div className="fehler" role="alert" style={{ margin: '12px 28px 0' }}>
      <strong>Sicherheitsrisiko in der Supabase-Einstellung</strong>
      {probleme.map((p) => <div key={p}>{p}</div>)}
    </div>
  )
}

function SeitenLaden({ children }) {
  const loc = useLocation()
  return <Absturz key={loc.pathname}><Suspense fallback={<div className="laden" role="status">Seite lädt …</div>}>{children}</Suspense></Absturz>
}

const FirmaCtx = createContext(null)
/** { firma, reloadFirma } */
export const useFirma = () => useContext(FirmaCtx)

export default function App() {
  const [session, setSession] = useState(devJwt ? { dev: true } : undefined)
  const [demo, setDemo] = useState(demoMode ? null : { aus: true })
  const loc = useLocation()
  const freigabeToken = loc.pathname.match(/^\/freigabe\/([0-9a-f-]{36})$/i)?.[1]
  const portalToken = loc.pathname.match(/^\/portal\/([0-9a-f-]{36})$/i)?.[1]
  const buchung = loc.pathname === '/termin'

  useEffect(() => {
    if (!demoMode) return
    import('./demo/pgrest.js')
      .then((m) => m.demoDb())
      .then((r) => setDemo({ persistent: r.persistent, hinweis: r.hinweis }))
      .catch((e) => setDemo({ fehler: e.message || String(e) }))
  }, [])

  useEffect(() => {
    if (devJwt) { setOfflineScope(offlineScope(url, demoMode ? 'demo' : 'dev')); return }
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === 'SIGNED_OUT') geraetAufraeumen()   // auch aus einem anderen Tab oder aus der Ferne abgemeldet
      setOfflineScope(offlineScope(url, s?.user?.id)); setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (demoMode && !demo) return <DemoStart />
  if (demo?.fehler) return <div className="fehler" style={{ margin: 40 }}>Die Demo-Datenbank konnte in diesem Browser nicht starten: {demo.fehler}<div style={{ marginTop: 12 }}><DemoNotfall /></div></div>
  if (freigabeToken) return <SeitenLaden><Freigabe token={freigabeToken} /></SeitenLaden>
  if (portalToken) return <SeitenLaden><Portal token={portalToken} /></SeitenLaden>
  if (buchung) return <SeitenLaden><Termin /></SeitenLaden>
  if (loc.pathname === '/impressum') return <SeitenLaden><Impressum /></SeitenLaden>
  if (/^\/widerruf(\/|$)/.test(loc.pathname)) return <SeitenLaden><Widerruf token={loc.pathname.match(/^\/widerruf\/([0-9a-f-]{36})$/i)?.[1]} /></SeitenLaden>
  if (loc.pathname === '/datenschutz-hinweis') return <SeitenLaden><Datenschutzhinweis /></SeitenLaden>
  if (session === undefined) return <div className="laden" style={{ padding: 40 }}>Lädt …</div>
  if (!session) return <Login />
  return <Angemeldet key={session.user?.id || "dev"} session={session} demo={demoMode ? demo : null} />
}

/** Meldet dieses Gerät nach langem Leerlauf ab. Ohne Netz nicht: Sonst käme man in der Halle nicht mehr hinein. */
function useLeerlauf(aktiv, angemeldetAm) {
  useEffect(() => {
    if (!aktiv) return
    let zuletzt = 0
    const pruefen = () => {
      if (!navigator.onLine || !leerlaufAbgelaufen({ angemeldetAm })) return false
      geraetAufraeumen()
      supabase.auth.signOut({ scope: 'local' })   // nur dieses Gerät
      return true
    }
    const regung = () => { const t = Date.now(); if (t - zuletzt < 15000) return; if (pruefen()) return; zuletzt = t; aktivMerken(t) }
    if (!pruefen()) regung()
    const uhr = setInterval(pruefen, 30000)
    const arten = ['pointerdown', 'keydown', 'scroll']
    arten.forEach((a) => window.addEventListener(a, regung, { passive: true, capture: true }))
    return () => { clearInterval(uhr); arten.forEach((a) => window.removeEventListener(a, regung, { capture: true })) }
  }, [aktiv, angemeldetAm])
}

/** Nach der Anmeldung: nur freigeschaltete Konten (Migration 054) kommen in die App */
const APP_GELADEN = performance.now()
function Angemeldet({ session, demo }) {
  const echt = !demoMode && !session.dev
  const [runde, setRunde] = useState(0)
  const zugang = useZugang(echt, runde)
  useLeerlauf(echt, session.user?.last_sign_in_at)
  const [neuesPasswort, setNeuesPasswort] = useState(echt && rueckkehr === 'neu')
  useEffect(() => (echt && zugang === 'frei' ? fehlerSenden((werte) => supabase.rpc('fehler_melden', werte)) : undefined), [echt, zugang])
  // Zeit bis zur ersten Seite: Laden der App plus Prüfung des Zugangs, ohne die Zeit am Anmeldeformular
  const beginn = useRef(performance.now()), verdeckt = useRef(document.hidden)
  useEffect(() => { const f = () => { verdeckt.current = true }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [])
  useEffect(() => { if (echt && zugang === 'frei' && !verdeckt.current) startMelden(APP_GELADEN + performance.now() - beginn.current, { version: __APP_STAND__ }) }, [echt, zugang])
  // PDF-Bausteine in Ruhe nachladen, damit Rechnung und Annahmeprotokoll auch bei schlechtem Netz gleich da sind
  useEffect(() => {
    if (zugang !== 'frei' || navigator.connection?.saveData) return
    const t = setTimeout(() => { for (const f of [() => import('./lib/pdf'), () => import('./lib/annahme-pdf'), () => import('./PdfAnsicht')]) f().catch(() => {}) }, 8000)
    return () => clearTimeout(t)
  }, [zugang])
  const raus = () => { geraetAufraeumen(); supabase.auth.signOut() }
  // Gesperrt oder aus der Ferne abgemeldet: zwischengespeicherte Kundendaten von diesem Gerät entfernen
  useEffect(() => {
    if (!['gesperrt', 'beendet', 'notsperre', 'zeit'].includes(zugang)) return
    geraetAufraeumen()
    if (zugang === 'beendet') supabase.auth.signOut({ scope: 'local' })
  }, [zugang])
  if (zugang === 'beendet') return <div className="laden" style={{ padding: 40 }}>Dieses Gerät wurde abgemeldet …</div>
  if (zugang === 'pruefen') return <div className="laden" style={{ padding: 40 }}>Lädt …</div>
  if (zugang === 'code' || zugang === 'einrichten') return <ZweiFaktorSperre stand={zugang} onFertig={() => setRunde((r) => r + 1)} abmelden={raus} />
  if (zugang === 'notsperre' || zugang === 'zeit') return <Gesperrt grund={zugang} abmelden={raus} />
  if (zugang === 'gesperrt') {
    return <NichtFreigeschaltet email={session.user?.email} abmelden={raus} />
  }
  if (neuesPasswort) return <PasswortNeu email={session.user?.email} onFertig={() => setNeuesPasswort(false)} abmelden={raus} />
  return <><Shell session={session} demo={demo} />{echt && <AnmeldungBestaetigen email={session.user?.email} />}</>
}

/** Navigation – eine Quelle für Seitenleiste (PC) und „Mehr“-Seite (Handy) */
const NAV = [
  { links: [['/', 'home', 'Übersicht'], ['/neues', 'glocke', 'Neuigkeiten'], ['/stempeluhr', 'uhr', 'Stempeluhr'], ['/scannen', 'barcode', 'Scannen'], ['/halle', 'handy', 'Halle'], ['/mobil', 'handy', 'Mobil-Cockpit'], ['/leitstand', 'auftrag', 'Leitstand'], ['/plan', 'plan', 'Terminplan'], ['/checkin', 'checkin', 'Check-in'], ['/vorgaenge', 'rechnung', 'Vorgänge', 'Angebote Aufträge Rechnungen'], ['/leihwagen', 'lkw', 'Leihwagen'], ['/dokumente', 'inventur', 'Dokumente'], ['/chat', 'chat', 'Chat'], ['/tickets', 'ticket', 'Tickets']] },
  { gruppe: 'Kunden', links: [['/kunden', 'kunden', 'Kunden & Fahrzeuge'], ['/reifenhotel', 'reifen', 'Reifenhotel'], ['/kundenbindung', 'herz', 'Kunden binden']] },
  { gruppe: 'Geld', links: [['/bank', 'bank', 'Bank'], ['/mahnwesen', 'mahnung', 'Mahnwesen'], ['/nachkalkulation', 'kalk', 'Nachkalkulation'], ['/kooperation', 'koop', 'Kooperation'], ['/hu', 'hu', 'HU-Abrechnung']] },
  { gruppe: 'Lager & Einkauf', links: [['/artikel', 'artikel', 'Artikel & Lager'], ['/bestellungen', 'bestellung', 'Bestellungen'], ['/retouren', 'bestellung', 'Retouren & Altteilpfand'], ['/wareneingang', 'lkw', 'Wareneingang'], ['/teile-zuordnen', 'lkw', 'Teile zuordnen'], ['/posteingang', 'posteingang', 'Posteingang'], ['/lieferanten', 'lieferant', 'Lieferanten'], ['/inventur', 'inventur', 'Inventur'], ['/pakete', 'paket', 'Speisekarte & Pakete']] },
  { gruppe: 'System', links: [['/steuerberater', 'steuer', 'Steuerberater'], ['/datenuebernahme', 'import', 'Datenübernahme'], ['/datenschutz', 'hu', 'Datenschutz'], ['/einstellungen', 'einstellungen', 'Einstellungen']] },
]
const UNTEN = [['/', 'home', 'Übersicht'], ['/halle', 'handy', 'Halle'], ['/plan', 'plan', 'Plan'], ['/rechnungen', 'rechnung', 'Rechnungen']]

/** Menü ohne Bereiche, für die das Recht fehlt */
const navFuer = (darf) => NAV.map((g) => ({ ...g, links: g.links.filter(([to]) => darf(seitenRecht(to))) })).filter((g) => g.links.length)

/** Zahl neben einem Menüpunkt */
/** Markierung im Menü: gleitet zum aktiven Punkt. Misst nach jedem Zeichnen, weil Punkte je nach Rechten fehlen */
function MenuMarke() {
  const el = useRef(), { pathname } = useLocation()
  useLayoutEffect(() => { seiteGeoeffnet(pathname) }, [pathname])
  useLayoutEffect(() => {
    const a = el.current.parentElement.querySelector('a.active:not(.brand)'), m = el.current
    if (!a?.offsetHeight) return m.classList.remove('da')
    m.style.transform = `translateY(${a.offsetTop}px)`; m.style.height = `${a.offsetHeight}px`
    m.classList.add('da')
  })
  return <i ref={el} className="fx-marke" aria-hidden="true" />
}

function NavZahl({ n }) {
  return n > 0 ? <span className="nav-zahl"><span aria-hidden="true">{zahlText(n)}</span><span className="nur-vorlesen">, {n} offen</span></span> : null
}

/** Handy: feste Leiste unten (4 Hauptbereiche + Mehr) und eine aufgeräumte „Mehr“-Seite */
function MobilNav({ neues, abmelden, firma, suchen }) {
  const loc = useLocation()
  const [offen, setOffen] = useState(false)
  const [navSuche, setNavSuche] = useState(''), mehr = useRef()
  useFokus(mehr, offen)
  useZurueck(() => setOffen(false), offen)
  useEffect(() => { setOffen(false); setNavSuche('') }, [loc.pathname])
  useEffect(() => {
    if (!offen) return
    const esc = (e) => e.key === 'Escape' && setOffen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [offen])
  const aktiv = (to) => navAktiv(loc.pathname, to)
  const darf = useRechte(), nav = navFuer(darf)
  const unten = UNTEN.map((l) => (darf(seitenRecht(l[0])) ? l : ['/stempeluhr', 'uhr', 'Stempeluhr']))
  const gruppen = navFiltern(nav, navSuche)
  const inMehr = !unten.some(([to]) => aktiv(to))
  const verborgen = nav.flatMap((g) => g.links).filter(([to]) => to !== '/neues' && !unten.some(([u]) => u === to)).reduce((s, [to]) => s + zahlFuer(neues, to), 0)
  return (
    <>
      <nav className="mobil-leiste" aria-label="Hauptnavigation">
        {unten.map(([to, icon, text]) => (
          <NavLink key={to} to={to} end={to === '/'} className={aktiv(to) && !offen ? 'active' : ''}>
            <span className="mehr-icon"><Icon name={icon} size={22} /><NavZahl n={zahlFuer(neues, to)} /></span><span>{text}</span>
          </NavLink>
        ))}
        <button type="button" className={offen || inMehr ? 'active' : ''} onClick={() => setOffen((o) => !o)} aria-expanded={offen}>
          <span className="mehr-icon"><Icon name="mehr" size={22} />{verborgen > 0 ? <NavZahl n={verborgen} /> : zahlFuer(neues, '/neues') > 0 && <i className="punkt" />}</span><span>Mehr</span>
        </button>
      </nav>
      {offen && (
        <div ref={mehr} tabIndex={-1} className="mobil-mehr" role="dialog" aria-label="Alle Bereiche">
          <div className="mobil-mehr-kopf">
            <b>{firma?.name || 'Werkstatt'}</b>
            <button type="button" className="btn small ghost" onClick={() => setOffen(false)}>Schließen</button>
          </div>
          <SucheKnopf kompakt onClick={() => { setOffen(false); suchen() }} />
          <label className="field nav-filter">Bereich finden<input type="search" value={navSuche} onChange={e => setNavSuche(e.target.value)} placeholder="z. B. Rechnungen" /></label>
          {!gruppen.length && <p role="status">Keine passenden Bereiche.</p>}
          {gruppen.map((g) => (
            <section key={g.gruppe || 'start'}>
              <h2>{g.gruppe || 'Täglich'}</h2>
              <div className="kacheln">
                {g.links.map(([to, icon, text]) => (
                  <NavLink key={to} to={to} end={to === '/'} className={aktiv(to) ? 'active' : ''}>
                    <Icon name={icon} size={24} /><span>{text}</span>
                    <NavZahl n={zahlFuer(neues, to)} />
                  </NavLink>
                ))}
              </div>
            </section>
          ))}
          <section>
            <h2>Darstellung</h2>
            <ThemeSchalter flaeche />
            <BetraegeKnopf className="btn ghost" />
          </section>
          {abmelden && <button type="button" className="btn ghost" style={{ marginTop: 8 }} onClick={abmelden}><Icon name="abmelden" />Abmelden</button>}
        </div>
      )}
    </>
  )
}

function Shell({ session, demo }) {
  const abmelden = () => {
    geraetAufraeumen()
    return supabase.auth.signOut()
  }
  const [firma, setFirma] = useState(undefined)
  const [firmaFehler, setFirmaFehler] = useState(null)
  const loc = useLocation()
  // Firmendaten zwischenspeichern: ohne Netz gilt der letzte Stand – nie „keine Firma“ annehmen, nur weil das Laden scheitert
  const reloadFirma = () => mitCache('firma', async () => ({ f: await ladeFirma() }))
    .then((r) => { setFirmaFehler(null); setFirma(r.f ?? null) })
    .catch((e) => { setFirmaFehler(e); setFirma((alt) => (alt === undefined ? undefined : alt)) })
  const tagRunde = useTagWechsel(loc)
  const neues = useNeues(loc.pathname)
  const darf = useRechte(), fehlt = darf(seitenRecht(loc.pathname)) ? null : seitenRecht(loc.pathname)
  const [suche, setSuche] = useState(false)
  useSucheTaste(useCallback(() => setSuche(true), []))
  useEffect(() => { reloadFirma() }, [])
  const team = useTeamLaden(), mail = session.user?.email

  if (firma === undefined && firmaFehler) {
    return (
      <div style={{ padding: 40, maxWidth: 560 }}>
        <h1>Keine Verbindung</h1>
        <p>{simuliert()
          ? 'Der Offline-Test ist eingeschaltet. Deshalb können die Firmendaten nicht geladen werden.'
          : 'Die Firmendaten konnten nicht geladen werden. Bitte Internetverbindung prüfen.'}</p>
        <p className="muted">{firmaFehler.message}</p>
        <div className="actions">
          {simuliert() && <Btn variant="primary" onClick={() => { setSimuliert(false); window.location.reload() }}>Offline-Test beenden</Btn>}
          <Btn onClick={() => { setFirmaFehler(null); reloadFirma() }}>Nochmal versuchen</Btn>
        </div>
      </div>
    )
  }
  if (firma === undefined) return <div className="laden" style={{ padding: 40 }}>Lädt …</div>

  const ohneFirma = !firma && loc.pathname !== '/einstellungen'

  return (
    <FirmaCtx.Provider value={{ firma, reloadFirma }}><ScanAnbieter>
      <div className={`app ${/^\/(halle|checkin)/.test(loc.pathname) ? 'handy' : ''}`}>
        <a className="skip-link" href="#hauptinhalt" onClick={e => { e.preventDefault(); document.getElementById('hauptinhalt')?.focus() }}>Zum Hauptinhalt</a>
        <nav className="side" aria-label="Hauptnavigation">
          <MenuMarke />
          <NavLink to="/" end className="brand">
            <span className="logo"><Icon name="auftrag" size={19} /></span>
            <span>{firma?.name || 'Werkstatt'}<small>{(mail && (team.namen[mail.toLowerCase()] ? autorName(mail) : mail)) || (demo ? 'Demo-Version' : 'Testmodus')}</small></span>
          </NavLink>
          <SucheKnopf onClick={() => setSuche(true)} />
          {navFuer(darf).map((g) => (
            <Fragment key={g.gruppe || 'start'}>
              {g.gruppe && <div className="gruppe">{g.gruppe}</div>}
              {g.links.map(([to, icon, text]) => (
                <NavLink key={to} to={to} end={to === '/'} className={navAktiv(loc.pathname, to) ? 'active' : ''}><Icon name={icon} />{text}<NavZahl n={zahlFuer(neues, to)} /></NavLink>
              ))}
            </Fragment>
          ))}
          <div className="unten">
            <FensterKnopf />
            <BetraegeKnopf />
            <ThemeSchalter />
            {!session.dev && <button className="link" onClick={abmelden}><Icon name="abmelden" size={16} />Abmelden</button>}
          </div>
        </nav>
        <MobilNav neues={neues} abmelden={session.dev ? null : abmelden} firma={firma} suchen={() => setSuche(true)} />
        {suche && <Suche onClose={() => setSuche(false)} />}
        <main className="main" id="hauptinhalt" tabIndex={-1}>
          <FensterVerbindung />
          <StempelLeiste />
          <OfflineLeiste />
          <SicherheitsWarnung />
          <NotsperreHinweis />
          <MeldungenWaechter ich={session.user?.email} />
          {demo && <DemoLeiste persistent={demo.persistent} Ladebild={DemoStart} />}
          {demo?.hinweis && <div className="hinweis" style={{ margin: '12px 28px 0' }}>{demo.hinweis}</div>}
          {ohneFirma ? (
            <Navigate to="/einstellungen" replace />
          ) : fehlt ? <KeinRecht recht={fehlt} /> : (
            <SeitenLaden key={tagRunde}><Routes>
              <Route path="/" element={<Dashboard key={session.user?.id || "demo"} userId={session.user?.id || "demo"} />} />
              <Route path="/kunden" element={<Kunden />} />
              <Route path="/kunden/:id" element={<KundeDetail key={loc.pathname} />} />
              <Route path="/fahrzeug/:id" element={<Fahrzeughistorie key={loc.pathname} />} />
              <Route path="/artikel" element={<Artikel />} />
              <Route path="/lieferanten" element={<Lieferanten />} />
              <Route path="/wareneingang" element={<Wareneingaenge />} />
              <Route path="/wareneingang/:id" element={<WareneingangDetail key={loc.pathname} />} />
              <Route path="/leihwagen" element={<Leihwagen />} />
              <Route path="/datenschutz" element={<Datenschutz />} />
              <Route path="/dokumente" element={<Dokumente />} />
              <Route path="/teile-zuordnen" element={<TeileZuordnen />} />
              <Route path="/vorgaenge" element={<Vorgaenge />} />
              <Route path="/auftraege" element={<Auftraege />} />
              <Route path="/auftraege/:id" element={<AuftragDetail key={loc.pathname} />} />
              <Route path="/rechnungen" element={<Rechnungen />} />
              <Route path="/rechnungen/:id" element={<RechnungDetail key={loc.pathname} />} />
              <Route path="/bank" element={<Bank />} />
              <Route path="/reifenhotel" element={<Reifenhotel />} />
              <Route path="/kooperation" element={<Kooperation />} />
              <Route path="/hu" element={<HuAbrechnung />} />
              <Route path="/mobil" element={<MobilePro />} />
              <Route path="/halle" element={<Halle />} />
              <Route path="/leitstand" element={<Leitstand key={session.user?.id || "demo"} userId={session.user?.id || "demo"} />} />
              <Route path="/tickets" element={<Tickets />} />
              <Route path="/stempeluhr" element={<Stempeluhr />} />
              <Route path="/scannen" element={<Scannen />} />
              <Route path="/neues" element={<Neues />} />
              <Route path="/chat" element={<Chat />} />
              <Route path="/mahnwesen" element={<Mahnwesen />} />
              <Route path="/nachkalkulation" element={<Nachkalkulation />} />
              <Route path="/plan" element={<Plan />} />
              <Route path="/bestellungen" element={<Bestellungen />} />
              <Route path="/retouren" element={<Retouren />} />
              <Route path="/bestellungen/:id" element={<BestellungDetail key={loc.pathname} />} />
              <Route path="/kundenbindung" element={<Kundenbindung />} />
              <Route path="/pakete" element={<Pakete />} />
              <Route path="/inventur" element={<Inventuren />} />
              <Route path="/inventur/:id" element={<InventurDetail key={loc.pathname} />} />
              <Route path="/posteingang" element={<Posteingang />} />
              <Route path="/halle/:id" element={<HalleAuftrag key={loc.pathname} />} />
              <Route path="/checkin" element={<CheckIn key={loc.key} />} />
              <Route path="/steuerberater" element={<Steuerberater />} />
              <Route path="/datenuebernahme" element={<Datenuebernahme key={loc.key} />} />
              <Route path="/einstellungen" element={<Einstellungen />} />
              <Route path="*" element={<NichtGefunden />} />
            </Routes></SeitenLaden>
          )}
        </main>
        {!ohneFirma && <Kurzbefehle suchen={() => setSuche(true)} />}
      </div>
    </ScanAnbieter></FirmaCtx.Provider>
  )
}

/** Ladeanzeige der Demo mit Fortschritt und Notfall-Knöpfen */
function DemoStart() {
  const [text, setText] = useState('Starte …')
  const [sek, setSek] = useState(0)
  useEffect(() => {
    let weg = () => {}
    import('./demo/pgrest.js').then((m) => { setText(m.demoStatus); weg = m.aufStatus(setText) })
    const t = setInterval(() => setSek((s) => s + 1), 1000)
    return () => { clearInterval(t); weg() }
  }, [])
  const pz = /\((\d+) %\)/.exec(text)
  const erzeugt = /Werkstattalltag|Bereite|Beispielfälle|räume auf|Richte Datenbank/.test(text)
  const breite = pz ? 10 + Number(pz[1]) * 0.85 : /Beispielfälle|räume auf/.test(text) ? 96 : Math.min(erzeugt ? 10 : 95, sek * 6)
  return (
    <main className="demo-start">
      <div className="demo-start-marke"><Icon name="auftrag" size={30} /></div>
      <h1>Werkstatt-App</h1>
      <p className="demo-start-satz">{erzeugt ? 'Der Musterbetrieb wird aufgebaut: ein Jahr Aufträge, Rechnungen, Einkauf und Reifenhotel. Das passiert nur beim ersten Start.' : 'Die Demo wird geöffnet.'}</p>
      <div className="demo-start-balken" role="progressbar" aria-label="Demo wird geladen" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(breite)}><div style={{ width: `${breite}%` }} /></div>
      <div className="demo-start-stand">{text} <span>({sek} s)</span></div>
      {sek >= (erzeugt ? 120 : 30) && (
        <div className="hinweis" style={{ marginTop: 16 }}>
          Das dauert ungewöhnlich lange. Ist die Demo noch in einem anderen Fenster oder Tab offen? Dann dieses schließen oder das andere.
          <div style={{ marginTop: 10 }}><DemoNotfall /></div>
        </div>
      )}
    </main>
  )
}

function DemoNotfall() {
  const neu = () => { window.location.hash = '#/'; window.location.reload() }
  const loeschen = async () => {
    try {
      const dbs = (await indexedDB.databases?.()) || []
      for (const d of dbs) if (d.name && /werkstatt-demo|pglite/i.test(d.name)) indexedDB.deleteDatabase(d.name)
    } catch { /* ignorieren */ }
    neu()
  }
  return (
    <div className="actions">
      <Btn onClick={neu}>Seite neu laden</Btn>
      <Btn variant="danger" onClick={loeschen}>Demo-Speicher löschen und neu starten</Btn>
    </div>
  )
}
