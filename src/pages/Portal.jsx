import { ibanText } from '../lib/eingabe'
import { RechtLinks } from './Rechtliches'
import PortalDatenschutz from '../PortalDatenschutz'
import PortalTor from '../PortalTor'
import Icon from '../Icon'
import { Fragment, useEffect, useRef, useState } from 'react'
import { Klapp, useFrisch, useTakt } from '../PortalTeil'
import { PortalAngebot } from '../PortalAngebote'
import { falls } from '../lib/ladefehler'
import { rpc, demoMode } from '../supabase'
import { Modal, useAction } from '../ui'
import { datum, download, eur, num, zeitText } from '../lib/format'
import { rechnungsDaten } from '../lib/rechnungsdaten'
import PdfViewer from '../PdfViewer'
import { girocodeText, qrDataUrl } from '../lib/girocode'

import { zahlungsdaten, offeneSumme } from '../lib/portalzahlung'
import { portalFotos, fotoArt } from "../lib/portalfotos"
import { freigabeStatus } from '../lib/portalfreigaben'
import { reifenProfil } from "../lib/portalreifen"
import { geraeteHinweis } from '../Meldungen'
import { hinweisStand, neueVonWerkstatt } from '../lib/portalhinweis'
import PortalTermine from "./PortalTermine"
import { portalStil, stilAusLink } from '../lib/portalstil'
import { portalHistorie } from '../lib/portalhistorie'
import { portalGarage } from '../lib/portalgarage'
import { portalStatus, portalAbholung } from '../lib/portalstatus'

/** Kundenportal – öffentlich, nur über den persönlichen Link. Alles frischt sich von selbst auf */
export default function Portal({ token }) { return <PortalTor key={token} link={token}>{(sitzung, ende) => <PortalSeite key={sitzung} token={sitzung} link={token} onEnde={ende} />}</PortalTor> }

/** token = Sitzung nach dem Nachweis (Migration 118), link = Kennung aus der Adresse */
function PortalSeite({ token, link, onEnde }) {
  const [run, busy] = useAction()
  const [pdf, setPdf] = useState(null)
  const [zahlen, setZahlen] = useState(null), termine = useRef()
  const holen = (name) => () => rpc(name, { p_token: token })
  const takt = useTakt(30000)
  const state = useFrisch(holen('portal_lesen'), takt)
  const angebote = useFrisch(() => falls(rpc('portal_angebote', { p_token: token }), null), takt)
  const aussehen = useFrisch(() => falls(rpc('portal_aussehen', { p_token: token }), null).catch(() => null), 0)   // nur Optik: fehlt sie, bleibt es klassisch
  const [mehr, setMehr] = useState(false)
  const d = state.data, stil = stilAusLink(window.location.hash) || portalStil(aussehen.data), alles = stil !== 'schlicht' || mehr
  // Seltener gebraucht und größer (Fotos): alle fünf Minuten, und sofort, wenn sich am Auto etwas getan hat
  const stand = d ? JSON.stringify([d.auftraege, d.freigaben, d.rechnungen, angebote.data?.angebote?.map((n) => n.status)]) : ''
  const lang = `${Math.floor(takt / 10)}|${stand}`
  const historie = useFrisch(holen('portal_servicehistorie'), lang)
  const freigaben = useFrisch(holen('portal_freigaben_historie'), lang)
  const fotos = useFrisch(holen('portal_fotos'), lang)
  const uebergaben = useFrisch(holen('portal_uebergaben'), lang)
  const reifen = useFrisch(holen('portal_reifenhotel'), lang)
  const zahlungen = useFrisch(holen('portal_zahlungsdaten'), lang)
  const bonus = useFrisch(holen('portal_bonus'), lang)

  // Sitzung abgelaufen oder Link ersetzt: zurück zum Nachweis, nichts bleibt stehen
  const vorbei = d === null && !state.error && token !== link
  useEffect(() => { if (vorbei) onEnde(true) }, [vorbei]) // eslint-disable-line react-hooks/exhaustive-deps

  const rechnungZeigen = (r) => run(async () => {
    const x = await rpc('portal_rechnung', { p_token: token, p_rechnung: r.id })
    if (!x) throw new Error('Rechnung nicht gefunden')
    const daten = rechnungsDaten(x.rechnung, x.positionen, { original: x.original })
    setPdf({ bytes: await (await import('../lib/pdf')).rechnungPdf(daten), name: `${r.rechnungsnr}.pdf`, titel: `${r.typ === 'storno' ? 'Stornorechnung' : 'Rechnung'} ${r.rechnungsnr}` })
  })
  const bezahlen = (r) => run(async () => {
    const aktuell = await rpc('portal_zahlungsdaten', {p_token:token})
    const frisch = (aktuell || []).find(x => x.id === r.id)
    const daten = zahlungsdaten(frisch)
    if (!daten) { zahlungen.reload(); throw new Error('Kein gültiger offener Betrag oder keine gültige Bankverbindung. Bitte Werkstatt kontaktieren.') }
    const text = girocodeText(daten)
    setZahlen({ r: frisch, daten, bild: text ? await qrDataUrl(text) : null })
  })
  const erinnerungen = (ok) => run(async () => { await rpc('portal_erinnerungen', { p_token: token, p_ok: ok }); state.reload() },
    ok ? 'Erinnerungen wieder eingeschaltet' : 'Sie bekommen keine Erinnerungen mehr')

  if (!d && state.loading || aussehen.data === undefined) return <div className="freigabe-seite"><div className="freigabe-box laden">Lädt …</div></div>
  if (state.error && !d) return <div className="freigabe-seite"><div className="freigabe-box"><h1>Verbindung nicht verfügbar</h1><p>Der aktuelle Status konnte nicht geladen werden.</p><button className="btn primary" onClick={state.reload}>Erneut versuchen</button></div></div>
  if (!d) return <div className="freigabe-seite"><div className="freigabe-box"><h1>Link ungültig</h1><p>Dieser Link ist nicht (mehr) gültig. Bitte fragen Sie in der Werkstatt nach einem neuen.</p></div></div>
  const F = d.firma || {}
  const liste = angebote.data?.angebote || [], neue = liste.filter((n) => n.status === 'offen'), alte = liste.filter((n) => n.status !== 'offen')
  const bilder = portalFotos(fotos.data), garage = portalGarage(d.fahrzeuge), hu = garage.filter((f) => ['bald', 'ueberfaellig'].includes(f.hu)).length
  const arbeiten = portalHistorie(historie.data), offen = zahlungen.data || []
  const angebot = (n) => <PortalAngebot key={n.id} n={n} d={angebote.data} token={token} onPdf={setPdf} onFertig={() => { angebote.reload(); state.reload() }} />
  const Fehlt = ({ von, was }) => von.error && !von.data ? <p>{was} gerade nicht verfügbar. <button className="link" onClick={von.reload}>Nochmal laden</button></p> : null

  return (
    <div className="freigabe-seite">
      {demoMode && <div className="demo-leiste"><span><b>Demo</b> · So sieht dein Kunde sein Portal.</span><button className="link" onClick={() => window.history.back()}>← zurück zur App</button></div>}
      <div className={`freigabe-box portal stil-${stil}`}>
        <header className="portal-kopf">
          <div className="portal-firma">{F.name}</div>
          <h1>Hallo {d.kunde.anzeigename}</h1>
          <p role="status">{state.error ? `Keine Verbindung. Sie sehen den Stand von ${zeitText(state.am, { hour: '2-digit', minute: '2-digit' })} Uhr.` : `Stand ${zeitText(state.am, { hour: '2-digit', minute: '2-digit' })} Uhr, aktualisiert sich von selbst`}</p>
        </header>

        <button type="button" className="btn gross voll portal-termin-knopf" onClick={() => { termine.current.open = true; termine.current.scrollIntoView({ block: 'start' }) }}><Icon name="plan" /> Termin auswählen</button>

        {neue.length > 0 && <section className="portal-karte achtung"><h2>{neue.length === 1 ? 'Ihr Angebot' : 'Ihre Angebote'}</h2>{neue.map(angebot)}</section>}

        {d.freigaben.length > 0 && (
          <section className="portal-karte achtung">
            <h2>Ihre Freigabe wird gebraucht</h2>
            {d.freigaben.map((f) => (
              <a key={f.token} className="portal-zeile" href={`#/freigabe/${f.token}`}><span>{f.text}</span><b>{eur(f.brutto)}</b></a>
            ))}
          </section>
        )}

        {d.auftraege.length > 0 && (
          <section className="portal-karte">
            <h2>In der Werkstatt</h2>
            {d.auftraege.map((a) => {
              const status = portalStatus(a.status)
              const abholung = portalAbholung(a.abholung, a.status)
              return <div key={a.auftragsnr} className="portal-status-auftrag">
                <b>{a.kennzeichen || a.auftragsnr}</b><div className="muted">{a.kundenwunsch}</div>
                {status.bekannt ? <ol className="portal-status-stufen">{status.stufen.map(s => <li key={s.text} className={s.erreicht ? 'erreicht' : ''} aria-current={s.aktuell ? 'step' : undefined}>{s.text}</li>)}</ol> : <p>Status derzeit nicht verfügbar.</p>}
                {abholung && <div className="muted">Voraussichtlich fertig: {abholung} (unverbindlich)</div>}
              </div>
            })}
          </section>
        )}

        <PortalChat token={token} link={link} firma={F.name} offen={!['kacheln', 'schlicht'].includes(stil)} />

        {alles && alte.length > 0 && <Klapp icon="auftrag" titel="Frühere Angebote" kurz={alte.length}>{alte.map(angebot)}</Klapp>}

        <Klapp icon="rechnung" titel="Rechnungen" kurz={offen.length ? `${eur(offeneSumme(offen))} offen` : d.rechnungen.length || 'keine'} offen={offen.length > 0}>
          <Fehlt von={zahlungen} was="Offene Beträge sind" />
          {offen.map(r => <div key={r.id} className="portal-zeile"><div><b>{r.rechnungsnr}</b><br/><span className="muted">Fällig {datum(r.zahlungsziel)}, noch {eur(r.offen)}</span></div><button className="btn" disabled={busy} onClick={()=>bezahlen(r)}>Überweisen</button></div>)}
          {offen.length > 0 && <p className="muted">Eine vorbereitete Überweisung ist keine Zahlungsbestätigung.</p>}
          {offen.length > 0 && d.rechnungen.length > 0 && <h3>Alle Rechnungen</h3>}
          {!d.rechnungen.length && <p className="muted">Noch keine Rechnungen.</p>}
          {d.rechnungen.map((r) => (
            <button key={r.id} className="portal-zeile knopf" onClick={() => rechnungZeigen(r)} disabled={busy}>
              <div><b>{r.rechnungsnr}</b> <span className="muted">{datum(r.rechnungsdatum)}{r.typ === 'storno' && ' · Storno'}</span></div>
              <div style={{ textAlign: 'right' }}>{eur(r.summe_brutto)}</div>
            </button>
          ))}
        </Klapp>

        <PortalTermine innen={termine} token={token} takt={takt} fahrzeuge={d.fahrzeuge} />

        {!alles && <button type="button" className="btn gross voll portal-mehr" onClick={() => setMehr(true)}>Mehr: Fahrzeuge, Arbeiten, Fotos</button>}
        {alles && <Klapp icon="pkw" titel="Meine Fahrzeuge" kurz={hu ? 'HU beachten' : garage.length || 'keine'}>
          {!garage.length && <p className="muted">Noch keine Fahrzeuge hinterlegt.</p>}
          {garage.map((f, i) => (
            <article key={`${f.kennzeichen}-${i}`} className="portal-status-auftrag">
              <h3>{f.fahrzeug}</h3><b>{f.kennzeichen}</b>
              <p>Kilometerstand: {f.km == null ? 'Nicht hinterlegt' : `${num(f.km)} km`}</p>
              <p>Hauptuntersuchung: {f.huMonat || 'Nicht hinterlegt'} {f.hu !== 'unbekannt' && <span className={`badge ${f.hu === 'ueberfaellig' ? 'rot' : f.hu === 'bald' ? 'gelb' : 'grau'}`}>{({ueberfaellig:'Überfällig', bald:'Demnächst fällig', spaeter:'Später fällig'})[f.hu]}</span>}</p>
            </article>
          ))}
          <p className="muted">Stand laut Werkstatt. Änderungen bitte der Werkstatt mitteilen.</p>
        </Klapp>}

        {alles && (arbeiten.length > 0 || historie.error) && <Klapp icon="uhr" titel="Bisherige Arbeiten" kurz={arbeiten.length || null}>
          <Fehlt von={historie} was="Bisherige Arbeiten sind" />
          {arbeiten.map(r => <article key={r.id} className="portal-status-auftrag">
            <h3>{r.kennzeichen} · {r.datum ? datum(r.datum) : 'Datum unbekannt'}</h3>
            <p>{r.km == null ? 'Kilometerstand nicht hinterlegt' : `${num(r.km)} km`}</p>
            {r.arbeiten.length > 0 && <ul>{r.arbeiten.map((a,i)=><li key={i}>{a}</li>)}</ul>}
            <button className="btn" disabled={busy} onClick={()=>rechnungZeigen(r)}>Rechnung {r.rechnungsnr} anzeigen</button>
          </article>)}
          <p className="muted">Abgerechnete Arbeiten der letzten drei Jahre. Kein Serviceheft des Herstellers.</p>
        </Klapp>}

        {alles && ((freigaben.data || []).length > 0 || freigaben.error) && <Klapp icon="checkin" titel="Ihre Freigaben" kurz={freigaben.data?.length || null}>
          <Fehlt von={freigaben} was="Freigaben sind" />
          {(freigaben.data || []).map(f => <div key={f.id} className="portal-status-auftrag">
            <b>{f.text}</b><div>{eur(f.brutto)} inkl. MwSt. · {freigabeStatus(f)}</div>
            <div className="muted">Auftrag {f.auftragsnr} · {datum(f.erstellt_am)}{f.entschieden_am ? ` · entschieden ${new Date(f.entschieden_am).toLocaleString('de-DE', {timeZone:'Europe/Berlin'})}` : ''}</div>
          </div>)}
        </Klapp>}

        {alles && (bilder.length > 0 || fotos.error) && <Klapp icon="kamera" titel="Fotos" kurz={bilder.length || null}>
          <Fehlt von={fotos} was="Fotos sind" />
          {bilder.map(f => <article key={f.id} className="portal-status-auftrag"><b>{fotoArt(f.art)}</b><p className="muted">Auftrag {f.auftragsnr} · {datum(f.erstellt_am)}</p><img src={f.bild} alt={fotoArt(f.art)} loading="lazy" style={{width:'100%',maxHeight:420,objectFit:'contain'}} /></article>)}
        </Klapp>}

        {alles && ((reifen.data || []).length > 0 || reifen.error) && <Klapp icon="reifen" titel="Eingelagerte Reifen" kurz={reifen.data?.length || null}>
          <Fehlt von={reifen} was="Reifendaten sind" />
          {(reifen.data || []).map(r => { const p = reifenProfil(r); return <article className="portal-status-auftrag" key={r.id}>
            <b>{({sommer:'Sommerreifen',winter:'Winterreifen',ganzjahr:'Ganzjahresreifen'})[r.saison] || 'Radsatz'} · {r.kennzeichen || 'Ohne Fahrzeugzuordnung'}</b>
            <p>{[r.hersteller,r.profil,r.dimension].filter(Boolean).join(' · ') || 'Reifendaten nicht erfasst'}</p>
            <p>Einlagerung {r.einlagerungsnr} · seit {datum(r.eingelagert_am)} · {r.mit_felge?'mit Felgen':'ohne Felgen'}{r.dot ? ` · DOT ${r.dot}` : ''}</p>
            <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{['Vorne links','Vorne rechts','Hinten links','Hinten rechts'].map((label,i)=><div key={label}>{label}: <b>{p.werte[i]===null?'–':`${num(p.werte[i])} mm`}</b></div>)}</div>
            <p>{({kritisch:'Profiltiefe unter 1,6 mm – Werkstatt kontaktieren',pruefen:'Reifen vor nächstem Wechsel prüfen lassen',unvollstaendig:'Bewertung unvollständig',unbekannt:'Keine Profildaten',kein_hinweis:'Kein profilbezogener Warnhinweis'})[p.status]}{!p.vollstaendig && ' · Messwerte fehlen'}</p>
          </article> })}
          <p className="muted">Gespeicherte Messwerte, keine aktuelle Sicherheitsprüfung. Empfehlung: 3 mm Sommer, 4 mm Winter/Ganzjahr.</p>
        </Klapp>}

        {alles && (uebergaben.data || []).length > 0 && <Klapp icon="schluessel" titel="Fahrzeugübergaben" kurz={uebergaben.data.length}>
          {uebergaben.data.map(u => <p key={u.auftragsnr}>Auftrag {u.auftragsnr} · Übergeben am {new Date(u.erstellt_am).toLocaleString("de-DE",{timeZone:"Europe/Berlin"})}</p>)}
        </Klapp>}

        {alles && bonus.data?.aktiv && <Klapp icon="herz" titel="Mein Kundenbonus" kurz={`${bonus.data.punkte} Punkte`}><p>Einlösung und Teilnahmebedingungen bitte mit der Werkstatt klären.</p></Klapp>}

        <section className="portal-karte">
          <h2>Kontakt</h2>
          <p style={{ margin: 0 }}>{F.name}<br />{F.strasse}, {F.plz} {F.ort}{F.oeffnungszeiten && <><br /><span className="muted">{F.oeffnungszeiten}</span></>}</p>
          <div className="freigabe-knoepfe">
            {F.telefon && <a className="btn gross" href={`tel:${F.telefon.replace(/\s/g, '')}`}><Icon name="telefon" /> {F.telefon}</a>}
            {F.email && <a className="btn gross" href={`mailto:${F.email}`}><Icon name="mail" /> E-Mail schreiben</a>}
            {F.bewertung_link && <a className="btn gross" href={F.bewertung_link} target="_blank" rel="noreferrer">Bewertung abgeben</a>}
          </div>
        </section>

        <PortalDatenschutz token={token} firma={F.name} />
        <p className="muted" style={{ fontSize: '.85rem' }}>
          {d.kunde.erinnerung_ok
            ? <>Wir erinnern Sie an HU und Reifenwechsel. <button className="link" onClick={() => erinnerungen(false)}>Keine Erinnerungen mehr</button></>
            : <>Sie bekommen keine Erinnerungen. <button className="link" onClick={() => erinnerungen(true)}>Wieder erinnern</button></>}
        </p>
        {token !== link && !demoMode && <p><button type="button" className="btn" onClick={() => onEnde(false)}>Abmelden</button></p>}
        <RechtLinks />
      </div>
      {zahlen && <Modal title={`Rechnung ${zahlen.r.rechnungsnr} bezahlen`} onClose={() => setZahlen(null)}
        footer={<button className="btn primary" onClick={() => setZahlen(null)}>Fertig</button>}>
        {zahlen.bild && <div style={{ textAlign: 'center' }}>
          <img src={zahlen.bild} alt="GiroCode" width="200" height="200" />
          <p className="muted" style={{ marginTop: 4 }}>Am PC geöffnet? Code mit der Banking-App auf dem Handy scannen – alles ist ausgefüllt.</p>
        </div>}
        <p>Bitte Betrag und Empfänger vor der Überweisung prüfen. Der Betrag kann sich zwischenzeitlich ändern.</p>
        <dl className="kv">
          {[['Empfänger', zahlen.daten.name], ['IBAN', ibanText(zahlen.daten.iban)], ['Betrag', eur(zahlen.r.offen)], ['Verwendungszweck', zahlen.daten.zweck]].map(([k, v]) => (
            <Fragment key={k}><dt>{k}</dt><dd>{v} <button className="link" onClick={() => run(async () => { if (!navigator.clipboard) throw new Error("Kopieren nicht verfügbar"); await navigator.clipboard.writeText(k === 'Betrag' ? Number(zahlen.r.offen).toFixed(2).replace('.', ',') : String(v || '')) }, 'Kopiert')}>kopieren</button></dd></Fragment>
          ))}
        </dl>
      </Modal>}
      {pdf && <PdfViewer bytes={pdf.bytes} titel={pdf.titel} onClose={() => setPdf(null)} onSave={() => download(pdf.bytes, pdf.name, 'application/pdf')} />}
    </div>
  )
}


function PortalChat({ token, link, firma, offen }) {
  const [run, busy] = useAction()
  const [liste, setListe] = useState([])
  const [text, setText] = useState('')
  const box = useRef(), ort = useRef()
  const bekannt = useRef(null)
  const [ungesehen, setUngesehen] = useState(0)
  const [darf, setDarf] = useState(hinweisStand)
  const wer = firma || 'Ihre Werkstatt'
  // „Gelesen“ meldet erst portal_nachrichten, und das nur, wenn der Verlauf wirklich im Bild ist
  const holen = async () => {
    const b = ort.current?.open && !document.hidden && box.current?.getBoundingClientRect(), sichtbar = b && b.height > 0 && b.top < window.innerHeight && b.bottom > 0
    const l = sichtbar ? null : await falls(rpc('portal_nachrichten_stand', { p_token: token }), null)
    return l || rpc('portal_nachrichten', { p_token: token })
  }
  const laden = () => holen().then((l) => {
    const neu = bekannt.current ? neueVonWerkstatt(l || [], bekannt.current) : (l || []).filter((n) => n.von === 'werkstatt' && n.gelesen === false)
    bekannt.current = new Set((l || []).map((n) => n.id))
    setListe(l || [])
    if (!neu.length) return
    setUngesehen((n) => n + neu.length)
    // Ohne den Text: Der Hinweis steht auch auf einem gesperrten Bildschirm
    if (document.hidden) geraeteHinweis(`Neue Nachricht von ${wer}`, 'Zum Lesen antippen', `#/portal/${link}`)
  }).catch(() => {})
  const gelesen = () => setUngesehen(0)
  useEffect(() => {
    if (!ungesehen) return
    const alt = document.title
    document.title = `(${ungesehen}) Neue Nachricht`
    return () => { document.title = alt }
  }, [ungesehen])
  useEffect(() => {
    laden(); let n = 0
    const t = setInterval(() => { if (!document.hidden || ++n % 4 === 0) laden() }, 15000)   // im Hintergrund nur jede Minute
    const zurueck = () => { if (!document.hidden) laden() }
    document.addEventListener('visibilitychange', zurueck)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', zurueck) }
  }, [token]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [liste.length])
  const da = liste.length > 0
  useEffect(() => {   // hingescrollt oder aufgeklappt
    if (!da || !box.current || typeof IntersectionObserver === 'undefined') return
    const o = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { gelesen(); laden() } })
    o.observe(box.current); return () => o.disconnect()
  }, [da, token]) // eslint-disable-line react-hooks/exhaustive-deps
  const senden = () => run(async () => {
    if (!text.trim()) return
    await rpc('portal_schreiben', { p_token: token, p_text: text })
    setText('')
    await laden()
  })
  return (
    <div className="portal-chat" onPointerDown={gelesen} onFocus={gelesen}>
      {ungesehen > 0 && <button type="button" className="btn primary portal-neu" onPointerDown={(e) => e.stopPropagation()} onFocus={(e) => e.stopPropagation()} /* sonst verschwindet er vor dem Klick */ onClick={() => { if (ort.current) ort.current.open = true; ort.current?.scrollIntoView({ block: 'center' }); gelesen() }}>{ungesehen === 1 ? 'Neue Nachricht' : `${ungesehen} neue Nachrichten`} von {wer}</button>}
      <Klapp icon="chat" titel={`Nachricht an ${firma || 'die Werkstatt'}`} kurz={liste.length || null} offen={offen} innen={ort}>
      {liste.length > 0 && (
        <div className="chat-verlauf" ref={box} style={{ maxHeight: 300 }}>
          {liste.map((n) => (
            <div key={n.id} className={`blase ${n.von === 'kunde' ? 'ich' : 'du'}`}>
              {n.von === 'werkstatt' && <div className="blase-autor">{n.autor}</div>}
              <div className="blase-text">{n.text}</div>
              <div className="blase-zeit">{zeitText(n.erstellt_am, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</div>
            </div>
          ))}
        </div>
      )}
      {darf === 'fragen' && <p className="muted" style={{ margin: 0 }}><button type="button" className="link" onClick={async () => { await Notification.requestPermission(); setDarf(hinweisStand()) }}>Bei neuer Nachricht Bescheid geben</button>, solange diese Seite offen ist.</p>}
      {darf === 'geht' && <p className="muted" style={{ margin: 0 }}>Bei neuer Nachricht erscheint ein Hinweis, solange diese Seite offen ist.</p>}
      <form className="chat-eingabe" onSubmit={(e) => { e.preventDefault(); senden() }}>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ihre Frage oder Nachricht …" aria-label="Ihre Nachricht" />
        <div className="chat-knoepfe"><button type="submit" className="btn primary" disabled={busy || !text.trim()}>Senden</button></div>
      </form>
      </Klapp>
    </div>
  )
}
