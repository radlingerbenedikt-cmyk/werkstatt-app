import { ibanText } from '../lib/eingabe'
import { RechtLinks } from './Rechtliches'
import PortalDatenschutz from '../PortalDatenschutz'
import Icon from '../Icon'
import { Fragment, useEffect, useRef, useState } from 'react'
import { rpc, demoMode } from '../supabase'
import { Modal, useAction, useLoad } from '../ui'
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
import { portalHistorie } from '../lib/portalhistorie'
import { portalGarage } from '../lib/portalgarage'
import { portalStatus, portalAbholung } from '../lib/portalstatus'

/** Kundenportal – öffentlich, nur über den persönlichen Link */
export default function Portal({ token }) {
  const [run, busy] = useAction()
  const [pdf, setPdf] = useState(null)
  const [zahlen, setZahlen] = useState(null)
  const state = useLoad(() => rpc('portal_lesen', { p_token: token }), [token])
  const historie = useLoad(() => rpc('portal_servicehistorie', { p_token: token }), [token])
  const freigaben = useLoad(() => rpc('portal_freigaben_historie', { p_token: token }), [token])
  const fotos = useLoad(() => rpc("portal_fotos", {p_token:token}), [token])
  const uebergaben = useLoad(() => rpc("portal_uebergaben", {p_token:token}), [token])
  const reifen = useLoad(() => rpc("portal_reifenhotel", {p_token:token}), [token])
  const zahlungen = useLoad(() => rpc("portal_zahlungsdaten", {p_token:token}), [token])
  const bonus = useLoad(() => rpc("portal_bonus", {p_token:token}), [token])
  const d = state.data
  const reloadRef = useRef(state.reload)
  reloadRef.current = state.reload
  useEffect(() => {
    if (state.loading) return
    const timer = setTimeout(() => { reloadRef.current() }, 30000)
    return () => clearTimeout(timer)
  }, [token, state.loading, d, state.error])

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

  if (state.loading && !d) return <div className="freigabe-seite"><div className="freigabe-box laden">Lädt …</div></div>
  if (state.error) return <div className="freigabe-seite"><div className="freigabe-box"><h1>Verbindung nicht verfügbar</h1><p>Der aktuelle Status konnte nicht geladen werden.</p><button className="btn primary" onClick={state.reload}>Erneut versuchen</button></div></div>
  if (!d) return <div className="freigabe-seite"><div className="freigabe-box"><h1>Link ungültig</h1><p>Dieser Link ist nicht (mehr) gültig. Bitte fragen Sie in der Werkstatt nach einem neuen.</p></div></div>
  const F = d.firma || {}

  return (
    <div className="freigabe-seite">
      {demoMode && <div className="demo-leiste"><span><b>Demo</b> · So sieht dein Kunde sein Portal.</span><button className="link" onClick={() => window.history.back()}>← zurück zur App</button></div>}
      <div className="freigabe-box portal">
        <div className="muted">{F.name}</div>
        <h1 style={{ margin: '4px 0 16px' }}>Hallo {d.kunde.anzeigename}</h1>
        {bonus.data?.aktiv && <section className="portal-karte"><h2>Mein Kundenbonus</h2><p><b>{bonus.data.punkte} Punkte</b></p><p>Einlösung und Teilnahmebedingungen bitte mit der Werkstatt klären.</p><button className="btn" onClick={bonus.reload}>Aktualisieren</button></section>}

        {d.freigaben.length > 0 && (
          <section className="portal-karte achtung">
            <h2>Ihre Freigabe wird gebraucht</h2>
            {d.freigaben.map((f) => (
              <a key={f.token} className="portal-zeile" href={`#/freigabe/${f.token}`}><span>{f.text}</span><b>{eur(f.brutto)} →</b></a>
            ))}
          </section>
        )}

        <section className="portal-karte">
          <h2>Mein Reifenhotel</h2><button className="btn" onClick={reifen.reload}>Aktualisieren</button>
          {reifen.loading ? <p>Lädt …</p> : reifen.error ? <p>Reifendaten nicht verfügbar.</p> : <>
            {!(reifen.data || []).length && <p>Keine aktuell eingelagerten Räder.</p>}
            {(reifen.data || []).map(r => { const p = reifenProfil(r); return <article className="portal-status-auftrag" key={r.id}>
              <b>{({sommer:'Sommerreifen',winter:'Winterreifen',ganzjahr:'Ganzjahresreifen'})[r.saison] || 'Radsatz'} · {r.kennzeichen || 'Ohne Fahrzeugzuordnung'}</b>
              <p>{[r.hersteller,r.profil,r.dimension].filter(Boolean).join(' · ') || 'Reifendaten nicht erfasst'}</p>
              <p>Einlagerung {r.einlagerungsnr} · seit {datum(r.eingelagert_am)} · {r.mit_felge?'mit Felgen':'ohne Felgen'}{r.dot ? ` · DOT ${r.dot}` : ''}</p>
              <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:8}}>{['Vorne links','Vorne rechts','Hinten links','Hinten rechts'].map((label,i)=><div key={label}>{label}: <b>{p.werte[i]===null?'–':`${num(p.werte[i])} mm`}</b></div>)}</div>
              <p role="status">{({kritisch:'Profiltiefe unter 1,6 mm – Werkstatt kontaktieren',pruefen:'Reifen vor nächstem Wechsel prüfen lassen',unvollstaendig:'Bewertung unvollständig',unbekannt:'Keine Profildaten',kein_hinweis:'Kein profilbezogener Warnhinweis'})[p.status]}{!p.vollstaendig && ' · Messwerte fehlen'}</p>
            </article> })}
            <p className="muted">Gespeicherte Messwerte, keine aktuelle Sicherheitsprüfung. Empfehlung: 3 mm Sommer, 4 mm Winter/Ganzjahr. Maximal 100 Radsätze.</p>
          </>}
        </section>
        <section className="portal-karte"><h2>Fahrzeugübergaben</h2><button className="btn" onClick={uebergaben.reload}>Aktualisieren</button>{uebergaben.error ? <p>Übergaben nicht verfügbar.</p> : uebergaben.loading ? <p>Lädt …</p> : (uebergaben.data || []).length === 0 ? <p>Keine dokumentierten Übergaben.</p> : uebergaben.data.map(u => <p key={u.auftragsnr}>Auftrag {u.auftragsnr} · Übergeben am {new Date(u.erstellt_am).toLocaleString("de-DE",{timeZone:"Europe/Berlin"})}</p>)}</section>
        {d.auftraege.length > 0 && (
          <section className="portal-karte">
            <h2>In der Werkstatt</h2>
            <div className="portal-zeile"><span className="muted" role="status">{state.loading ? 'Wird aktualisiert …' : 'Status geladen · automatische Aktualisierung alle 30 Sekunden'}</span><button className="btn" disabled={state.loading} onClick={state.reload}>Aktualisieren</button></div>
            {d.auftraege.map((a) => {
              const status = portalStatus(a.status)
              const abholung = portalAbholung(a.abholung, a.status)
              return <div key={a.auftragsnr} className="portal-status-auftrag">
                <b>{a.kennzeichen || a.auftragsnr}</b><div className="muted">{a.kundenwunsch}</div>
                {status.bekannt ? <ol className="portal-status-stufen">{status.stufen.map(s => <li key={s.text} className={s.erreicht ? 'erreicht' : ''} aria-current={s.aktuell ? 'step' : undefined}>{s.erreicht ? '✓ ' : '○ '}{s.text}</li>)}</ol> : <p>Status derzeit nicht verfügbar.</p>}
                {abholung && <div className="muted">Voraussichtlich fertig: {abholung} (unverbindlich)</div>}
              </div>
            })}
          </section>
        )}

        <section className="portal-karte">
          <h2>Zusatzarbeiten – Übersicht</h2>
          <button className="btn" disabled={freigaben.loading} onClick={freigaben.reload}>Aktualisieren</button>
          {freigaben.error ? <p>Freigaben konnten nicht geladen werden.</p> : freigaben.loading ? <p>Lädt …</p> : (freigaben.data || []).length === 0 ? <p>Keine Anfragen vorhanden.</p> : (freigaben.data || []).map(f => <div key={f.id} className="portal-status-auftrag">
            <b>{f.text}</b><div>{eur(f.brutto)} inkl. MwSt. · {freigabeStatus(f)}</div>
            <div className="muted">Auftrag {f.auftragsnr} · {datum(f.erstellt_am)}{f.entschieden_am ? ` · entschieden ${new Date(f.entschieden_am).toLocaleString('de-DE', {timeZone:'Europe/Berlin'})}` : ''}</div>
          </div>)}
          <p className="muted">Letzte 100 Anfragen. Offene Freigaben können Sie oben beantworten.</p>
        </section>
        <section className="portal-karte">
          <h2>Fotodokumentation</h2>
          <button className="btn" disabled={fotos.loading} onClick={fotos.reload}>Aktualisieren</button>
          {fotos.error ? <p>Fotos konnten nicht geladen werden.</p> : fotos.loading ? <p>Lädt …</p> : portalFotos(fotos.data).length === 0 ? <p>Keine freigegebenen Fotos.</p> : portalFotos(fotos.data).map(f => <article key={f.id} className="portal-status-auftrag"><b>{fotoArt(f.art)}</b><p className="muted">Auftrag {f.auftragsnr} · {datum(f.erstellt_am)}</p><img src={f.bild} alt={fotoArt(f.art)} loading="lazy" style={{width:'100%',maxHeight:420,objectFit:'contain'}} /></article>)}
          <p className="muted">Maximal 20 zuletzt freigegebene Fotos.</p>
        </section>
        <PortalTermine key={token} token={token} fahrzeuge={d.fahrzeuge} />
        <PortalChat token={token} firma={F.name} />

        <section className="portal-karte">
          <h2>Meine Fahrzeuggarage</h2>
          <p className="muted">{d.fahrzeuge.length} Fahrzeuge · {portalGarage(d.fahrzeuge).filter(f => ['bald', 'ueberfaellig'].includes(f.hu)).length} HU-Termine beachten</p>
          {!d.fahrzeuge.length && <p className="muted">Noch keine Fahrzeuge hinterlegt.</p>}
          {portalGarage(d.fahrzeuge).map((f, i) => (
            <article key={`${f.kennzeichen}-${i}`} className="portal-status-auftrag">
              <h3>{f.fahrzeug}</h3><b>{f.kennzeichen}</b>
              <p>Kilometerstand: {f.km == null ? 'Nicht hinterlegt' : `${num(f.km)} km`}</p>
              <p>Hauptuntersuchung: {f.huMonat || 'Nicht hinterlegt'} {f.hu !== 'unbekannt' && <span className={`badge ${f.hu === 'ueberfaellig' ? 'rot' : f.hu === 'bald' ? 'gelb' : 'grau'}`}>{({ueberfaellig:'Überfällig', bald:'Demnächst fällig', spaeter:'Später fällig'})[f.hu]}</span>}</p>
              {F.telefon && <a className="btn" href={`tel:${F.telefon.replace(/\s/g, '')}`}>Werkstatt kontaktieren</a>}
            </article>
          ))}
          <p className="muted">Stand laut Werkstatt. Änderungen bitte der Werkstatt mitteilen.</p>
        </section>

        <section className="portal-karte">
          <h2>Digitale Servicehistorie</h2>
          <p className="muted">Abgerechnete Fahrzeugleistungen der letzten drei Jahre (maximal 200 Rechnungen). Kein Herstellerserviceheft.</p>
          {historie.loading ? <p>Lädt …</p> : historie.error ? <p>Servicehistorie nicht verfügbar. <button className="btn" onClick={historie.reload}>Erneut versuchen</button></p> : <>
            {!portalHistorie(historie.data).length && <p className="muted">Keine abgerechneten Fahrzeugleistungen vorhanden.</p>}
            {portalHistorie(historie.data).map(r => <article key={r.id} className="portal-status-auftrag">
              <h3>{r.kennzeichen} · {r.datum ? datum(r.datum) : 'Datum unbekannt'}</h3>
              <p>{r.km == null ? 'Kilometerstand nicht hinterlegt' : `${num(r.km)} km`}</p>
              {r.arbeiten.length > 0 && <ul>{r.arbeiten.map((a,i)=><li key={i}>{a}</li>)}</ul>}
              <button className="btn" disabled={busy} onClick={()=>rechnungZeigen(r)}>Rechnung {r.rechnungsnr} anzeigen</button>
            </article>)}
          </>}
        </section>

        {d.reifen.length > 0 && (
          <section className="portal-karte">
            <h2>Bei uns eingelagert</h2>
            {d.reifen.map((r) => (
              <div key={r.einlagerungsnr} className="portal-zeile">
                <div><b>{r.saison === 'winter' ? '❄️ Winterreifen' : r.saison === 'sommer' ? '☀️ Sommerreifen' : 'Reifen'}</b> <span className="muted">{[r.dimension, r.hersteller, r.mit_felge && 'mit Felgen'].filter(Boolean).join(' · ')}</span>
                  <div className="muted">seit {datum(r.eingelagert_am)}{r.profil_min != null && ` · Profil mind. ${num(r.profil_min)} mm`}</div></div>
              </div>
            ))}
          </section>
        )}

        <section className="portal-karte">
          <h2>Offene Zahlungen</h2>
          <button className="btn" onClick={zahlungen.reload} disabled={zahlungen.loading}>Aktualisieren</button>
          {zahlungen.loading ? <p>Lädt …</p> : zahlungen.error ? <p>Zahlungsdaten nicht verfügbar.</p> : <>
            <p><b>{eur(offeneSumme(zahlungen.data))}</b> offen (maximal 200 Rechnungen)</p>
            {(zahlungen.data || []).map(r => <div key={r.id} className="portal-zeile"><div>{r.rechnungsnr}<br/><span className="muted">Fällig: {datum(r.zahlungsziel)} · Rest {eur(r.offen)}</span></div><button className="btn" disabled={busy} onClick={()=>bezahlen(r)}>Überweisung vorbereiten</button></div>)}
          </>}
          <p className="muted">Eine vorbereitete Überweisung ist keine Zahlungsbestätigung.</p>
        </section>
        <section className="portal-karte">
          <h2>Rechnungen</h2>
          {!d.rechnungen.length && <p className="muted">Noch keine Rechnungen.</p>}
          {d.rechnungen.map((r) => (
            <div key={r.id}>
              <button className="portal-zeile knopf" onClick={() => rechnungZeigen(r)} disabled={busy}>
                <div><b>{r.rechnungsnr}</b> <span className="muted">{datum(r.rechnungsdatum)}{r.typ === 'storno' && ' · Storno'}</span></div>
                <div style={{ textAlign: 'right' }}>{eur(r.summe_brutto)}</div>
              </button>
            </div>
          ))}
        </section>

        <section className="portal-karte">
          <h2>Kontakt</h2>
          <p style={{ margin: 0 }}>{F.name}<br />{F.strasse}, {F.plz} {F.ort}{F.oeffnungszeiten && <><br /><span className="muted">{F.oeffnungszeiten}</span></>}</p>
          <div className="freigabe-knoepfe">
            {F.telefon && <a className="btn gross" href={`tel:${F.telefon.replace(/\s/g, '')}`}><Icon name="telefon" /> {F.telefon}</a>}
            {F.email && <a className="btn gross" href={`mailto:${F.email}`}><Icon name="mail" /> E-Mail schreiben</a>}
            {F.bewertung_link && <a className="btn gross" href={F.bewertung_link} target="_blank" rel="noreferrer">⭐ Bewertung abgeben</a>}
          </div>
        </section>

        <p className="muted" style={{ fontSize: '.85rem' }}>
          {d.kunde.erinnerung_ok
            ? <>Wir erinnern Sie an HU und Reifenwechsel. <button className="link" onClick={() => erinnerungen(false)}>Keine Erinnerungen mehr</button></>
            : <>Sie bekommen keine Erinnerungen. <button className="link" onClick={() => erinnerungen(true)}>Wieder erinnern</button></>}
        </p>
        <PortalDatenschutz token={token} firma={F.name} />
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


function PortalChat({ token, firma }) {
  const [run, busy] = useAction()
  const [liste, setListe] = useState([])
  const [text, setText] = useState('')
  const box = useRef(), ort = useRef()
  const bekannt = useRef(null)
  const [ungesehen, setUngesehen] = useState(0)
  const [darf, setDarf] = useState(hinweisStand)
  const wer = firma || 'Ihre Werkstatt'
  const laden = () => rpc('portal_nachrichten', { p_token: token }).then((l) => {
    const neu = neueVonWerkstatt(l || [], bekannt.current)
    bekannt.current = new Set((l || []).map((n) => n.id))
    setListe(l || [])
    if (!neu.length) return
    setUngesehen((n) => n + neu.length)
    // Ohne den Text: Der Hinweis steht auch auf einem gesperrten Bildschirm
    if (document.hidden) geraeteHinweis(`Neue Nachricht von ${wer}`, 'Zum Lesen antippen', `#/portal/${token}`)
  }).catch(() => {})
  const gelesen = () => setUngesehen(0)
  useEffect(() => {
    if (!ungesehen) return
    const alt = document.title
    document.title = `(${ungesehen}) Neue Nachricht`
    return () => { document.title = alt }
  }, [ungesehen])
  useEffect(() => { laden(); const t = setInterval(laden, 15000); return () => clearInterval(t) }, [token]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [liste.length])
  const senden = () => run(async () => {
    if (!text.trim()) return
    await rpc('portal_schreiben', { p_token: token, p_text: text })
    setText('')
    await laden()
  })
  return (
    <section className="portal-karte" ref={ort} onPointerDown={gelesen} onFocus={gelesen}>
      {ungesehen > 0 && <button type="button" className="btn primary portal-neu" onClick={() => { ort.current?.scrollIntoView({ block: 'center' }); gelesen() }}>{ungesehen === 1 ? 'Neue Nachricht' : `${ungesehen} neue Nachrichten`} von {wer}</button>}
      <h2><Icon name="chat" /> Nachricht an {firma || 'die Werkstatt'}</h2>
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
    </section>
  )
}
