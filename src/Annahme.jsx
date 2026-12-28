import { useNeu } from './useNeu'
import { bruttoAus } from './lib/durchsicht'
import Icon from './Icon'
import { zahlLesen, zahlOder } from './lib/zahl'
import { nachrichtPruefen } from './lib/kundenkommunikation'
import { useEffect, useRef, useState } from 'react'
import { fotoTeilbar } from "./lib/portalfotos"
import { supabase, q, rpc, demoMode } from './supabase'
import { useFirma } from './App'
import { Badge, Btn, Card, Field, Modal, SearchSelect, useAction, useDialog, useLoad, useToast } from './ui'
import { kartenPreis, kartenSuche, kartenSumme, kartenText } from './lib/kartentext'
import { datum, datumZeit, eur, isoDatum } from './lib/format'
import { verkleinern } from './lib/bild'
import { mailSenden, signatur } from './MailVersand'
import { IM_BROWSER, KONTAKT, kontaktLinks } from './lib/kontakt'
import { ANGEBOTE } from './lib/durchsicht'
import { OHNE_VERMERK, mitVermerk } from './lib/versand'
import { abonnieren, mitCache, versuche } from './lib/offline'
import './lib/offline-jobs'

export const WARN_ICONS = { Motorkontrolle: 'motor', ABS: 'abs', Airbag: 'airbag', Öldruck: 'oeldruck', Batterie: 'batterie', Bremse: 'bremswarnung', Reifendruck: 'reifendruck', ESP: 'esp', Kühlmittel: 'kuehlmittel', Service: 'service' }
export const WARNLEUCHTEN = ['Motorkontrolle', 'ABS', 'Airbag', 'Öldruck', 'Batterie', 'Bremse', 'Reifendruck', 'ESP', 'Kühlmittel', 'Service']

/* ---------- Foto aufnehmen (Handy öffnet direkt die Kamera) ---------- */
export function FotoKnopf({ onFoto, children = <><Icon name="kamera" /> Foto</>, className = '', multiple = false, max, qualitaet, ...p }) {
  const ref = useRef()
  const [run, busy] = useAction()
  return (
    <>
      <Btn className={className} disabled={busy} onClick={() => ref.current?.click()} {...p}>{busy ? 'Lädt …' : children}</Btn>
      <input ref={ref} type="file" accept="image/*" capture="environment" multiple={multiple} hidden
        onChange={(e) => {
          const dateien = [...e.target.files]
          e.target.value = ''
          if (dateien.length) run(async () => { for (const d of dateien) await onFoto(await verkleinern(d, max, qualitaet)) })
        }} />
    </>
  )
}

/* ---------- Unterschriftenfeld ---------- */
export function Unterschrift({ onChange }) {
  const ref = useRef()
  const zeichnen = useRef(false)
  const leer = useRef(true)
  useEffect(() => {
    const c = ref.current
    const r = c.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    c.width = r.width * dpr
    c.height = r.height * dpr
    const ctx = c.getContext('2d')
    ctx.scale(dpr, dpr)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#111827'
  }, [])
  const punkt = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const leeren = () => {
    const c = ref.current
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
    leer.current = true
    onChange(null)
  }
  return (
    <div>
      <canvas ref={ref} className="unterschrift" aria-label="Unterschriftenfeld"
        onPointerDown={(e) => { e.preventDefault(); ref.current.setPointerCapture(e.pointerId); zeichnen.current = true; const ctx = ref.current.getContext('2d'); ctx.beginPath(); ctx.moveTo(...punkt(e)); ctx.lineTo(...punkt(e)); ctx.stroke() }}
        onPointerMove={(e) => { if (!zeichnen.current) return; const ctx = ref.current.getContext('2d'); ctx.lineTo(...punkt(e)); ctx.stroke(); leer.current = false }}
        onPointerUp={() => { zeichnen.current = false; if (!leer.current) onChange(ref.current.toDataURL('image/png')) }}
        onPointerLeave={() => { if (zeichnen.current) { zeichnen.current = false; if (!leer.current) onChange(ref.current.toDataURL('image/png')) } }} />
      <div className="actions" style={{ justifyContent: 'space-between', marginTop: 4 }}>
        <span className="muted" style={{ fontSize: '.8rem' }}>Mit dem Finger unterschreiben</span>
        <button className="link" onClick={leeren}>Löschen</button>
      </div>
    </div>
  )
}

/* ---------- Fahrzeugskizze (Draufsicht) zum Markieren von Schäden ---------- */
export function Skizze({ punkte = [], onTap }) {
  const ref = useRef()
  const tap = (e) => {
    if (!onTap) return
    const r = ref.current.getBoundingClientRect()
    onTap({ x: Math.round(((e.clientX - r.left) / r.width) * 1000) / 10, y: Math.round(((e.clientY - r.top) / r.height) * 1000) / 10 })
  }
  return (
    <div className="skizze" ref={ref} onClick={tap} role={onTap ? 'button' : undefined} aria-label="Fahrzeugskizze – tippen, um einen Schaden zu markieren">
      <svg viewBox="0 0 240 120" preserveAspectRatio="none">
        <text x="6" y="64" fontSize="8" fill="#9aa3ad" transform="rotate(-90 6 64)" textAnchor="middle">vorne</text>
        <text x="234" y="64" fontSize="8" fill="#9aa3ad" transform="rotate(90 234 64)" textAnchor="middle">hinten</text>
        {[[52, 14], [52, 106], [180, 14], [180, 106]].map(([x, y]) => <rect key={x + '' + y} x={x - 16} y={y - 6} width="32" height="12" rx="4" fill="#4b5563" />)}
        <path d="M22 40 Q22 18 50 18 L196 18 Q222 18 222 42 L222 78 Q222 102 196 102 L50 102 Q22 102 22 80 Z" fill="#f3f4f6" stroke="#6b7280" strokeWidth="2" />
        <path d="M70 26 L92 30 L92 90 L70 94 Q62 60 70 26 Z" fill="#dbeafe" stroke="#9ca3af" />
        <path d="M168 30 L184 27 Q190 60 184 93 L168 90 Z" fill="#dbeafe" stroke="#9ca3af" />
        <rect x="96" y="30" width="68" height="60" rx="6" fill="none" stroke="#d1d5db" />
        <line x1="130" y1="18" x2="130" y2="102" stroke="#e5e7eb" />
      </svg>
      {punkte.map((p, i) => <span key={i} className="schaden-punkt" style={{ left: `${p.x}%`, top: `${p.y}%` }}>{i + 1}</span>)}
    </div>
  )
}

/* ---------- Diktieren (Spracherkennung des Browsers) ---------- */
const Erkennung = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
export function Diktat({ onText }) {
  const [an, setAn] = useState(false)
  const rec = useRef()
  if (!Erkennung) return null
  const start = () => {
    try {
      const r = new Erkennung()
      r.lang = 'de-DE'
      r.interimResults = false
      r.onresult = (e) => onText([...e.results].map((x) => x[0].transcript).join(' '))
      r.onend = () => setAn(false)
      r.onerror = () => setAn(false)
      r.start()
      rec.current = r
      setAn(true)
    } catch { setAn(false) }
  }
  return <Btn className={an ? 'danger' : ''} onClick={() => (an ? rec.current?.stop() : start())} aria-label="Diktieren">{an ? '⏹ Stopp' : '🎤 Diktieren'}</Btn>
}

/* ---------- Auswahl-Chips ---------- */
export function Chips({ werte, aktiv, onToggle }) {
  return (
    <div className="chips">
      {werte.map(([w, label]) => (
        <button key={w} type="button" className={`chip ${aktiv(w) ? 'an' : ''}`} aria-pressed={!!aktiv(w)} onClick={() => onToggle(w)}>{label}</button>
      ))}
    </div>
  )
}

/* ---------- Nachricht an den Kunden (E-Mail) ---------- */
export function NachrichtModal({ titel, art, auftragId, rechnungId, an: anStart = '', betreff: bStart, text: tStart, anhaenge, kunde, onClose, onSent }) {
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const toast = useToast()
  const [an, setAn] = useState(anStart)
  const [betreff, setBetreff] = useState(bStart)
  const [text, setText] = useState(tStart)
  const [vorschau, setVorschau] = useState(null)
  const links = kontaktLinks(kunde, text)
  const merken = () => navigator.clipboard?.writeText(text)
  const senden = () => run(async () => {
    const empf = nachrichtPruefen({ an, betreff, text })
    const anh = anhaenge ? await anhaenge() : []
    if (demoMode) { setVorschau({ an: empf, anh: anh.map((a) => a.dateiname) }); return }
    const log = { auftrag_id: auftragId || null, rechnung_id: rechnungId || null, art, empfaenger: empf, betreff, text, anhaenge: anh.map((a) => a.dateiname) }
    const { vermerkt } = await mitVermerk(() => mailSenden({ an: empf, betreff, text, antwortAn: firma?.email, anhaenge: anh }), (v) => q(supabase.from('rechnung_versand').insert({ ...log, ...v })))
    if (!vermerkt) toast.err(new Error(OHNE_VERMERK))
    onSent?.()
    onClose()
  }, demoMode ? undefined : `Nachricht an ${an.trim()} gesendet`)

  if (vorschau) {
    return (
      <Modal title="Vorschau – so würde die E-Mail verschickt" onClose={onClose} wide footer={<Btn variant="primary" onClick={onClose}>Schließen</Btn>}>
        <div className="hinweis">Demo: Es wurde nichts verschickt.</div>
        <dl className="kv"><dt>An</dt><dd>{vorschau.an}</dd><dt>Betreff</dt><dd><b>{betreff}</b></dd>
          {vorschau.anh.length > 0 && <><dt>Anhänge</dt><dd>{vorschau.anh.map((a) => <div key={a}><Icon name="klammer" /> {a}</div>)}</dd></>}</dl>
        <pre className="mail-text">{text}</pre>
      </Modal>
    )
  }
  return (
    <Modal title={titel} onClose={onClose} wide
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={senden} disabled={busy}>{demoMode ? 'Vorschau (Demo)' : busy ? 'Wird gesendet …' : 'Senden'}</Btn></>}>
      <div className="form">
        <Field label="An" wide><input type="email" value={an} onChange={(e) => setAn(e.target.value)} placeholder="kunde@beispiel.de" /></Field>
        <Field label="Betreff" wide><input value={betreff} onChange={(e) => setBetreff(e.target.value)} /></Field>
        <Field label="Nachricht" wide><textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
      <div className="label" style={{ marginTop: 12 }}>Oder auf anderem Weg{anhaenge && ' (ohne Anhang)'}</div>
      <div className="kontakt-knoepfe">
        {KONTAKT.filter(([k]) => links[k] && k !== 'telefon').map(([k, l]) => <a key={k} className="btn" href={links[k]} onClick={() => { merken()?.catch(() => {}) }} {...(IM_BROWSER.includes(k) ? { target: '_blank', rel: 'noreferrer' } : {})}>{l}</a>)}
        <Btn onClick={async () => { try { await merken(); toast.ok('Text kopiert') } catch { toast.err('Kopieren nicht möglich. Bitte den Text markieren.') } }}>Text kopieren</Btn>
      </div>
      {links.signal && <p className="muted" style={{ marginBottom: 0 }}>Signal übernimmt keinen Text. Er ist dann schon kopiert und lässt sich dort einfügen.</p>}
    </Modal>
  )
}

export const anredeKurz = (K) => {
  if (!K.firmenname && K.nachname && /^herr$/i.test(K.anrede || '')) return `Hallo Herr ${K.nachname},`
  if (!K.firmenname && K.nachname && /^frau$/i.test(K.anrede || '')) return `Hallo Frau ${K.nachname},`
  return `Hallo ${[K.vorname, K.nachname].filter(Boolean).join(' ') || ''},`.replace(' ,', ',')
}

export function freigabeLink(token) {
  return `${window.location.origin}${window.location.pathname}#/freigabe/${token}`
}

/* ---------- Fotos eines Auftrags ---------- */
const ARTEN = { annahme: 'Annahme', schaden: 'Schaden', tacho: 'Tacho', freigabe: 'Freigabe', fertig: 'Fertig', sonstiges: 'Sonstiges' }
export function FotoKarte({ auftragId, gross }) {
  const dialog = useDialog()
  const [run] = useAction()
  const [zoom, setZoom] = useState(null)
  const [art, setArt] = useState('sonstiges')
  const [wartend, setWartend] = useState([])
  const fotos = useLoad(() => mitCache(`fotos-${auftragId}`, async () => ({ liste: await q(supabase.from('auftrag_foto').select('id, art, bild, notiz, erstellt_am').eq('auftrag_id', auftragId).order('erstellt_am')) })), [auftragId])
  useEffect(() => abonnieren((st) => { if (st.anzahl === 0 && !st.speicherfehler && !st.offline) setWartend((w) => { if (w.length) fotos.reload(); return [] }) }), [])  // eslint-disable-line react-hooks/exhaustive-deps
  const neu = async (bild) => {
    const f = { id: crypto.randomUUID(), auftrag_id: auftragId, art, bild }
    const r = await versuche('foto', f, 'Foto')
    if (r.offline) setWartend((w) => [...w, { ...f, erstellt_am: new Date().toISOString(), wartet: true }])
    else fotos.reload()
  }
  const teilungen = useLoad(() => q(supabase.from('portal_foto_freigabe').select('foto_id,freigegeben')), [auftragId])
  const teilen = (f, ok) => run(async () => {
    if (!(await dialog.confirm(ok ? 'Dieses Foto im Kundenportal sichtbar machen? Bitte auf personenbezogene Daten und fremde Fahrzeuge prüfen.' : 'Portal-Freigabe widerrufen? Bereits gespeicherte Kopien bleiben beim Empfänger.', {ok: ok ? 'Freigeben' : 'Widerrufen'}))) return false
    if (!await rpc('portal_foto_setzen', {p_foto:f.id,p_freigabe:ok})) throw new Error('Foto nicht freigabefähig')
    teilungen.reload()
  })
  const loeschen = (f) => run(async () => {
    if (!(await dialog.confirm('Foto löschen?', { ok: 'Löschen', danger: true }))) return false
    await q(supabase.from('auftrag_foto').delete().eq('id', f.id))
    setZoom(null)
    fotos.reload()
  })
  return (
    <Card title={`Fotos${(fotos.data?.liste?.length || 0) + wartend.length ? ` (${(fotos.data?.liste?.length || 0) + wartend.length})` : ''}`} actions={<>
      <select value={art} onChange={(e) => setArt(e.target.value)} aria-label="Art des Fotos" style={{ width: 'auto' }}>
        {['sonstiges', 'fertig', 'schaden', 'annahme'].map((a) => <option key={a} value={a}>{ARTEN[a]}</option>)}
      </select>
      <FotoKnopf onFoto={neu} multiple className={gross ? 'gross' : ''}><Icon name="kamera" /> Foto</FotoKnopf>
    </>}>
      {!fotos.data?.liste?.length && !wartend.length && <p className="muted" style={{ margin: 0 }}>Noch keine Fotos.</p>}
      <div className="foto-raster">
        {[...(fotos.data?.liste || []), ...wartend].map((f) => (
          <button key={f.id} className="foto" onClick={() => !f.wartet && setZoom(f)}>
            <img src={f.bild} alt={ARTEN[f.art]} />
            <span>{f.wartet ? '⏳ wird übertragen' : `${ARTEN[f.art]}${f.notiz ? ` · ${f.notiz}` : ''}`}</span>
          </button>
        ))}
      </div>
      {zoom && (
        <Modal title={`${ARTEN[zoom.art]} · ${datumZeit(zoom.erstellt_am)}`} onClose={() => setZoom(null)} wide
          footer={<><Btn variant="danger" onClick={() => loeschen(zoom)}>Löschen</Btn><Btn onClick={() => setZoom(null)}>Schließen</Btn></>}>
          <img src={zoom.bild} alt="" style={{ width: '100%', borderRadius: 6 }} />
          {zoom.notiz && <p>{zoom.notiz}</p>}
          {fotoTeilbar(zoom) && <div>{teilungen.error ? <p>Freigabestatus nicht verfügbar.</p> : teilungen.loading ? <p>Lädt …</p> : <Btn onClick={() => teilen(zoom, !teilungen.data?.some(f => f.foto_id === zoom.id && f.freigegeben))}>{teilungen.data?.some(f => f.foto_id === zoom.id && f.freigegeben) ? 'Portal-Freigabe widerrufen' : 'Für Kundenportal freigeben'}</Btn>}</div>}
        </Modal>
      )}
    </Card>
  )
}

/* ---------- Freigaben (Zusatzarbeiten) ---------- */
const FR_STATUS = { offen: ['wartet', 'gelb'], freigegeben: ['freigegeben', 'gruen'], abgelehnt: ['abgelehnt', 'rot'], zurueckgezogen: ['zurückgezogen', 'grau'] }

export function FreigabeKarte({ auftrag, onChange, gross }) {
  const toast = useToast()
  const [run] = useAction()
  const [neu, setNeu] = useState(false)
  const [senden, setSenden] = useState(null)   // Liste der Anfragen, die zusammen verschickt werden
  const liste = useLoad(() => mitCache(`freigaben-${auftrag.id}`, async () => ({ l: await q(supabase.from('freigabe').select('*').eq('auftrag_id', auftrag.id).order('erstellt_am', { ascending: false })) })).then((x) => x.l), [auftrag.id])
  const gesperrt = ['abgerechnet', 'storniert'].includes(auftrag.status)
  const wartend = (liste.data || []).filter((x) => x.status === 'offen')
  const ids = (liste.data || []).filter((x) => x.status === 'freigegeben').map((x) => x.id)
  const vertraege = useLoad(async () => {
    if (!ids.length) return {}
    const [v, w] = await Promise.all([q(supabase.from('freigabe_vertrag').select('*').in('freigabe_id', ids)), q(supabase.from('widerruf').select('freigabe_id, eingang_am').in('freigabe_id', ids))]).catch(() => [[], []])
    return Object.fromEntries(v.map((x) => [x.freigabe_id, { ...x, widerrufen: w.find((y) => y.freigabe_id === x.freigabe_id)?.eingang_am }]))
  }, [ids.join()])

  const kopieren = async (fr) => {
    try { await navigator.clipboard.writeText(freigabeLink(fr.token)); toast.ok('Link kopiert – z. B. per WhatsApp schicken') } catch { toast.err('Kopieren nicht möglich: ' + freigabeLink(fr.token)) }
  }
  const zurueck = (fr) => run(async () => {
    await q(supabase.from('freigabe').update({ status: 'zurueckgezogen' }).eq('id', fr.id))
    liste.reload()
  })

  return (
    <Card title="Zusatzarbeiten / Freigaben" actions={!gesperrt && <>{wartend.length > 1 && <Btn className={gross ? 'gross' : ''} onClick={() => setSenden(wartend)}>Alle {wartend.length} zusammen senden</Btn>}<Btn variant="primary" className={gross ? 'gross' : ''} onClick={() => setNeu({})}>+ Freigabe anfragen</Btn></>}>
      {!liste.data?.length && <p className="muted" style={{ margin: 0 }}>Bei der Reparatur etwas gefunden? Foto und Preis eintragen – der Kunde gibt per Link frei, ohne dass du anrufen musst.</p>}
      {(liste.data || []).map((fr) => {
        const [lab, col] = FR_STATUS[fr.status]
        return (
          <div key={fr.id} className="freigabe-zeile">
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{fr.text}</b> · {eur(bruttoAus(fr.betrag_netto, fr.ust_satz))} brutto
              <div className="muted" style={{ fontSize: '.82rem' }}>
                angefragt {datumZeit(fr.erstellt_am)}{fr.entschieden_am && ` · ${lab} von ${fr.entschieden_von} am ${datumZeit(fr.entschieden_am)}`}
              </div>
            </div>
            <Badge color={col}>{lab}</Badge>
            {vertraege.data?.[fr.id]?.widerrufen ? <Badge color="rot">widerrufen {datum(vertraege.data[fr.id].widerrufen)}</Badge>
              : vertraege.data?.[fr.id] && !vertraege.data[fr.id].sofort_beginn && isoDatum() <= vertraege.data[fr.id].frist_bis && <Badge color="gelb">erst nach dem {datum(vertraege.data[fr.id].frist_bis)} beginnen</Badge>}
            {fr.status === 'offen' && (
              <div className="actions">
                <Btn className="small" onClick={() => kopieren(fr)}>Link kopieren</Btn>
                <Btn className="small" onClick={() => setSenden([fr])}>Senden</Btn>
                {demoMode && <Btn className="small" onClick={() => { window.location.hash = `#/freigabe/${fr.token}` }}>Als Kunde öffnen</Btn>}
                <Btn className="small" onClick={() => zurueck(fr)}>Zurückziehen</Btn>
              </div>
            )}
            {['abgelehnt', 'zurueckgezogen'].includes(fr.status) && !gesperrt && <div className="actions"><Btn className="small" onClick={() => setNeu(fr)}>Neu anfragen</Btn></div>}
          </div>
        )
      })}
      {neu && <FreigabeNeu auftrag={auftrag} vorlage={neu} onClose={() => setNeu(false)} onSaved={(fr) => { setNeu(false); liste.reload(); onChange?.(); setSenden([fr]) }} />}
      {senden && <FreigabeSenden auftrag={auftrag} liste={senden} onClose={() => setSenden(null)} />}
    </Card>
  )
}

/** vorlage: frühere Anfrage, die noch einmal gestellt wird. Die alte bleibt mit ihrer Antwort stehen. */
function FreigabeNeu({ auftrag, vorlage = {}, onClose, onSaved }) {
  const [run, busy] = useAction()
  const { firma } = useFirma()
  const satz = firma?.kleinunternehmer ? 0 : Number(firma?.standard_ust ?? 19)
  const [text, setText] = useState(vorlage.text || '')
  const [betrag, setBetrag] = useState(vorlage.betrag_netto ? String(vorlage.betrag_netto).replace('.', ',') : '')
  // Die Suche wartet auf die Speisekarte: Wer das Feld antippt, bevor sie da ist, sähe sonst eine leere Liste. Nach einer Störung lädt sie neu
  const karteRef = useRef(null)
  const karte = () => (karteRef.current ||= q(supabase.from('paket').select('*, paket_position(menge, einheit, einzelpreis_netto, artikel_id)').eq('aktiv', true).order('nr', { nullsFirst: false }).order('name')).catch((e) => { karteRef.current = null; throw e }))
  const [aus, setAus] = useState([]), [suchKey, setSuchKey] = useState(0)   // gewählte Arbeiten der Speisekarte
  const summe = kartenSumme(aus, Number(firma?.stundensatz_netto) || null), auto = useRef('')
  // Den Preis nur weiterzählen, solange ihn niemand von Hand geändert hat
  const kartenArbeit = (p) => {
    const neu = [...aus, p], s = kartenSumme(neu, Number(firma?.stundensatz_netto) || null).netto
    setAus(neu); setSuchKey((k) => k + 1)
    setText((t) => (t.trim() ? `${t.trim()}\n` : '') + kartenText(p))
    if (betrag === auto.current) { auto.current = s ? s.toFixed(2).replace('.', ',') : ''; setBetrag(auto.current) }
  }
  const preise = useLoad(async () => Object.fromEntries((await q(supabase.from('zusatzangebot').select('punkt, netto'))).map((p) => [p.punkt, Number(p.netto)])), [])
  const baustein = (k) => {
    if (!k) return
    const a = ANGEBOTE[k], n = preise.data?.[k]
    setText((t) => (t.trim() ? `${t.trim()}\n` : '') + `${a.arbeit}. ${a.warum || ''}`.trim())
    // Ein Preis kommt nur dazu, wenn das Feld leer war. Mehrere Arbeiten zählt der Mensch zusammen.
    if (n && !betrag && !text.trim()) setBetrag(String(n).replace('.', ','))
  }
  const [foto, setFoto] = useState(null)
  const [fotoDa, setFotoDa] = useState(null), anfragen = useNeu('freigabe')
  const netto = zahlOder(betrag, 0)
  const speichern = () => run(async () => {
    if (!text.trim()) throw new Error('Was soll gemacht werden?')
    if (!zahlLesen(betrag)) throw new Error('Preis fehlt')
    let fotoId = fotoDa?.bild === foto ? fotoDa.id : null   // zweiter Versuch nach einem Abbruch: Foto nicht doppelt anlegen
    if (foto && !fotoId) { fotoId = (await q(supabase.from('auftrag_foto').insert({ auftrag_id: auftrag.id, art: 'freigabe', bild: foto, notiz: text.trim() }).select('id').single())).id; setFotoDa({ bild: foto, id: fotoId }) }
    const fr = await anfragen({ auftrag_id: auftrag.id, text: text.trim(), betrag_netto: netto, foto_id: fotoId || (foto ? null : vorlage.foto_id) || null })
    onSaved(fr)
  })
  return (
    <Modal title="Freigabe beim Kunden anfragen" onClose={onClose}
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Anfrage erstellen</Btn></>}>
      <div className="form">
        <div className="wide"><SearchSelect key={suchKey} label="Aus der Speisekarte" placeholder="Nummer oder Arbeit, z. B. Bremse" value={null} onSelect={kartenArbeit}
          search={async (t) => kartenSuche(await karte(), t)} render={(p) => `${p.nr ? `${p.nr} · ` : ''}${p.name} · ${kartenPreis(p, Number(firma?.stundensatz_netto) || null) == null ? 'Preis offen' : `${eur(bruttoAus(kartenPreis(p, Number(firma?.stundensatz_netto) || null), satz))} brutto`}`} /></div>
        {summe.offen.length > 0 && <p className="hinweis wide" role="status" style={{ margin: 0 }}>Ohne Preis auf der Speisekarte: {summe.offen.join(', ')}. Bitte unten selbst dazurechnen.</p>}
        <Field label="Befund aus der Durchsicht" wide><select value="" onChange={(e) => baustein(e.target.value)}><option value="">Auswählen und einfügen …</option>{Object.entries(ANGEBOTE).filter(([, a]) => a.arbeit).map(([k, a]) => <option key={k} value={k}>{a.name}</option>)}</select></Field>
        <Field label="Was ist zu tun?" wide><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Bremsscheiben und -beläge hinten erneuern, Verschleißgrenze erreicht" /></Field>
        <Field label="Preis netto (€)" hint={netto ? `= ${eur(bruttoAus(netto, satz))} ${satz ? 'inkl. MwSt.' : 'ohne MwSt.'}` : ''}><input inputMode="decimal" value={betrag} onChange={(e) => setBetrag(e.target.value)} /></Field>
        <Field label="Foto">
          {foto ? <div><img src={foto} alt="" style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 6 }} /><button className="link" onClick={() => setFoto(null)}>entfernen</button></div>
            : <FotoKnopf onFoto={async (b) => setFoto(b)}><Icon name="kamera" /> Foto aufnehmen</FotoKnopf>}
        </Field>
      </div>
      {auftrag.kostengrenze != null && <p className="muted">Kostengrenze laut Annahme: {eur(auftrag.kostengrenze)} netto.</p>}
    </Modal>
  )
}

/** Eine oder mehrere Anfragen in einer Nachricht. Jede hat ihren eigenen Link, der Kunde entscheidet einzeln. */
export function FreigabeSenden({ auftrag, liste, onClose }) {
  const { firma } = useFirma()
  const K = auftrag.kunde, mehrere = liste.length > 1
  const punkte = liste.map((fr) => `${fr.text}\nKosten: ${eur(bruttoAus(fr.betrag_netto, fr.ust_satz))}${Number(fr.ust_satz) ? ' inkl. MwSt.' : ''}\n${freigabeLink(fr.token)}`).join('\n\n')
  return (
    <NachrichtModal titel={mehrere ? `${liste.length} Freigabe-Anfragen an den Kunden` : 'Freigabe-Anfrage an den Kunden'} art="freigabe" auftragId={auftrag.id} an={K.email || ''} kunde={K} onClose={onClose}
      betreff={`Ihre Freigabe: ${auftrag.fahrzeug?.kennzeichen || `Auftrag ${auftrag.auftragsnr}`}`}
      text={`${anredeKurz(K)}\n\nan Ihrem Fahrzeug ${auftrag.fahrzeug?.kennzeichen || ''} ist uns etwas aufgefallen. Bitte geben Sie ${mehrere ? 'jede Arbeit einzeln' : 'die Arbeit'} über den Link frei oder lehnen Sie ab:\n\n${punkte}\n\nBei Fragen rufen Sie gerne an${firma?.telefon ? `: ${firma.telefon}` : '.'}\n\n${signatur(firma)}`} />
  )
}
