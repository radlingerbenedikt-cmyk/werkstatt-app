import { nurWenn } from '../lib/nurwenn'
import { useLive } from '../Fenster'
import { UhrEin, ZeitpunktEin } from '../ZeitEin'
import { ganzeZahl, zahlLesen } from '../lib/zahl'
import { pruefen, zwischen } from '../lib/gueltig'
import LoeschKnopf from '../LoeschKnopf'
import { terminFragen } from '../rueckfragen'
import { TeilePunkt, bedarfLaden } from '../TeileAmpel'
import TerminErinnerung from '../TerminErinnerung'
import { teileAmpel } from '../lib/teilebedarf'
import { festpreisPosition } from '../lib/festpreis'
import { satzVon } from '../Durchsicht'
import Icon from '../Icon'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { useRechte } from '../Rechte'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Badge, Btn, Card, Field, Loading, Luecken, Modal, Page, Table, useAction, useDialog, useLoad, useToast } from '../ui'
import { useAendern } from '../useAendern'
import Selbst from '../Selbst'
import { Ungespeichert, useMerkForm } from '../useMerkForm'
import { ausLokal, datum, eur, isoDatum, lokalInput, uhr, zeitText } from '../lib/format'
import { mitLuecken } from '../lib/ladefehler'
import { GoogleStand, GoogleTermin, useGoogle } from '../GoogleKalender'
import { nichtDa } from '../lib/arbeitszeit'
import { tagStart, plusTage, wochentag, minutenAmTag, zeitAmTag, zeitraum, blaettern, kalenderwoche, feiertag, eintraegeJeTag, uhrzeiten } from '../lib/kalender'
import { AgendaAnsicht, MonatAnsicht, WocheAnsicht } from '../KalenderAnsichten'
import Zeitraster, { PPM, STATUS_TEXT, hm, istHeute, minuten } from '../Zeitraster'
import ZugSchild from '../ZugSchild'
import { useZiehen } from '../lib/ziehen'
import { qrDataUrl } from '../lib/girocode'
import { NeuerAuftrag } from './Auftraege'
import AktionKalkulation from './AktionKalkulation'
import { waNr } from '../lib/kontakt'
import { freieTermine } from '../lib/terminoptimierung'
import { SammelVersand } from './Kundenbindung'

const GoogleEinrichten = lazy(() => import('../GoogleKalender').then((m) => ({ default: m.GoogleEinrichten })))
const Plaetze = lazy(() => import('../WerkstattEinrichten').then((m) => ({ default: m.Plaetze })))

export const terminLink = () => `${window.location.origin}${window.location.pathname}#/termin`
const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
const tagText = (d) => d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' })
const tel = (x) => String(x || '').replace(/[^0-9+]/g, '')
const ANSICHTEN = [['tag', 'Bühnen'], ['liste', 'Liste'], ['woche', 'Woche'], ['monat', 'Monat'], ['agenda', 'Agenda']]
const KEINE = []
const KAL_KEY = 'werkstatt.kalender.v2'
/** Zuletzt benutzte Ansicht dieses Geräts, sonst der Bühnenplan */
function gemerkt() {
  let g = {}
  try { g = JSON.parse(localStorage.getItem(KAL_KEY)) || {} } catch { /* Standard nehmen */ }
  return { ansicht: ANSICHTEN.some(([k]) => k === g.ansicht) ? g.ansicht : 'tag', extra: g.extra !== false, google: g.google !== false }
}

export default function Plan() {
  const darf = useRechte()
  const [params, setParams] = useSearchParams()
  const { firma } = useFirma(), mitErinnern = 'termin_erinnerung' in (firma || {})   // Migration 116
  const reiter = params.get('r') || 'plan'
  const anfragen = useLoad(() => q(supabase.from('termin_anfrage').select('id').eq('status', 'neu')).catch(() => []))
  const zahl = anfragen.data?.length || 0
  const setR = (r) => setParams(r === 'plan' ? {} : { r })
  return (
    <Page title="Terminplan" sub="Bühnenplan, Kalender, Online-Termine und Aktionstage">
      <div className="reiter">
        {[['plan', 'Kalender'], ['anfragen', `Online-Anfragen${zahl ? ` (${zahl})` : ''}`], ['aktionen', 'Aktionstage'], ...(mitErinnern ? [['erinnern', 'Erinnern']] : []), ...(darf('einstellungen') ? [['einstellungen', 'Buchung einrichten']] : [])].map(([k, l]) =>
          <button key={k} className={reiter === k ? 'an' : ''} onClick={() => setR(k)}>{l}</button>)}
      </div>
      {reiter === 'plan' && <PlanAnsicht anfragenZahl={zahl} zuAnfragen={() => setR('anfragen')} zuEinrichten={darf('einstellungen') ? () => setR('einstellungen') : null} />}
      {reiter === 'anfragen' && <Anfragen onChange={anfragen.reload} />}
      {reiter === 'aktionen' && <Aktionstage />}
      {reiter === 'erinnern' && mitErinnern && <TerminErinnerung />}
      {reiter === 'einstellungen' && (darf('einstellungen') ? <BuchungEinrichten /> : <div className="info">Die Buchung einrichten kann nur, wer das Recht „Einstellungen“ hat. Ein Chef vergibt es unter Einstellungen → Zugänge.</div>)}
    </Page>
  )
}

/* =====================================================================
   Plan: Tag (Spalten = Bühnen) und Woche
   ===================================================================== */
function PlanAnsicht({ anfragenZahl, zuAnfragen, zuEinrichten }) {
  const nav = useNavigate()
  const { firma } = useFirma()
  const [run] = useAction(), toast = useToast()
  const [tag, setTag] = useState(tagStart(new Date()))
  const [ansicht, setAnsicht] = useState(() => gemerkt().ansicht)
  const [extra, setExtra] = useState(() => gemerkt().extra)   // Leihwagen und Abholungen mit anzeigen
  const [zeigGoogle, setZeigGoogle] = useState(() => gemerkt().google), [fremd, setFremd] = useState(null)
  const [platzWahl, setPlatz] = useState('')                   // '' = alle, 'ohne', sonst Bühnen-ID
  const platz = ansicht === 'tag' ? '' : platzWahl             // der Bühnenplan zeigt immer alle Plätze
  const dialog = useDialog()
  const [wann, setWann] = useState(null)                       // auf einen Tag gelegt: Uhrzeit fehlt noch
  const [frisch, setFrisch] = useState(null)
  useEffect(() => { try { localStorage.setItem(KAL_KEY, JSON.stringify({ ansicht, extra, google: zeigGoogle })) } catch { /* nur Komfort */ } }, [ansicht, extra, zeigGoogle])
  const [bearbeiten, setBearbeiten] = useState(null)
  const [neu, setNeu] = useState(null)
  const [anfrage, setAnfrage] = useState(null)
  const [suchdauer, setSuchdauer] = useState(60)
  const [suchpuffer, setSuchpuffer] = useState(15)
  const { von, bis } = zeitraum(ansicht, tag)
  const g = useGoogle(von, bis), google = zeigGoogle && !platz ? g.termine : KEINE

  useLive(() => state.reload())
  const state = useLoad(async () => {
    const [holen, fehlt] = mitLuecken()
    const [buehnen, auftraege, ohne, anfragen, leih, abholungen, teile, abwesend] = await Promise.all([
      q(supabase.from('hebebuehne').select('*').eq('aktiv', true).order('sort')),
      q(supabase.from('auftrag').select('id, auftragsnr, status, termin, dauer_min, buehne_id, kundenwunsch, quelle, aktionstag_id, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)')
        .gte('termin', von.toISOString()).lt('termin', bis.toISOString()).neq('status', 'storniert').order('termin').limit(1000)),
      q(supabase.from('auftrag').select('id, auftragsnr, status, termin, dauer_min, buehne_id, kundenwunsch, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)')
        .in('status', ['angenommen', 'in_arbeit']).is('buehne_id', null).not('fahrzeug_id', 'is', null).order('annahme_am', { ascending: false }).limit(40)),
      q(supabase.from('termin_anfrage').select('*').eq('status', 'neu').gte('start', von.toISOString()).lt('start', bis.toISOString()).order('start')),
      holen(q(supabase.from('leihvertrag').select('id, status, von, bis, verlaengert_bis, leihwagen(kennzeichen), kunde(anzeigename)').in('status', ['reserviert', 'ausgegeben']).lt('von', bis.toISOString()).limit(500)), [], 'Leihwagen'),
      holen(q(supabase.from('auftrag').select('id, auftragsnr, abholung, kunde(anzeigename), fahrzeug(kennzeichen)').gte('abholung', von.toISOString()).lt('abholung', bis.toISOString())
        .in('status', ['angenommen', 'in_arbeit', 'fertig']).limit(500)), [], 'Abholungen'),
      holen(bedarfLaden().then((b) => teileAmpel(b.zeilen)), new Map(), 'Teile'),
      holen(rpc('abwesend', { p_von: isoDatum(von), p_bis: isoDatum(plusTage(bis, -1)) }), [], 'Abwesenheit'),
    ])
    return { fehlt, teile, abwesend: nichtDa(abwesend, isoDatum(von), isoDatum(plusTage(bis, -1))), buehnen, auftraege, ohne: ohne.filter((a) => !a.termin || (new Date(a.termin) >= von && new Date(a.termin) < bis) || new Date(a.termin) < von), anfragen, leih, abholungen, von: von.getTime(), bis: bis.getTime() }
  }, [von.getTime(), bis.getTime()])

  const raster = firma?.termin_raster || 30
  const zeiten = firma?.termin_zeiten?.[String(((wochentag(tag) + 6) % 7) + 1)]
  const roh = state.data
  // Platzfilter wirkt auf alle Ansichten; Konflikte und freie Termine rechnen immer mit allen Plätzen
  const d = useMemo(() => roh && (platz ? { ...roh, buehnen: platz === 'ohne' ? roh.buehnen : roh.buehnen.filter((b) => b.id === platz),
    auftraege: roh.auftraege.filter((a) => (platz === 'ohne' ? !a.buehne_id : a.buehne_id === platz)) } : roh), [roh, platz])
  const jeTag = useMemo(() => d ? eintraegeJeTag({ auftraege: d.auftraege, anfragen: d.anfragen, google, ...(extra && !platz ? { leih: d.leih, abholungen: d.abholungen } : {}) }, von, bis) : {}, [d, extra, platz, google, von.getTime(), bis.getTime()])
  const aktuell = roh && roh.von === von.getTime() && roh.bis === bis.getTime()
  // Tagesfenster: Öffnungszeit, erweitert um alle Termine
  const fenster = useMemo(() => {
    let a = zeiten ? minuten(zeiten[0]) : 450, b = zeiten ? minuten(zeiten[1]) : 1020
    for (const x of [...(d?.auftraege || []), ...(d?.anfragen || []).map((t) => ({ termin: t.start, dauer_min: t.dauer_min }))]) {
      const t = new Date(x.termin); const m = minutenAmTag(t)
      a = Math.min(a, m); b = Math.max(b, m + (x.dauer_min || 60))
    }
    for (const l of Object.values(jeTag)) for (const e of l) if (e.art === 'google' && !e.ganz) { const m = minutenAmTag(e.zeit); a = Math.min(a, m); b = Math.max(b, Math.min(1440, m + (e.ende - e.zeit) / 60000)) }
    return [Math.floor(a / 60) * 60, Math.min(1440, Math.ceil(b / 60) * 60)]
  }, [d, zeiten, jeTag])

  const heuteGoogle = (jeTag[isoDatum(tag)] || []).filter((e) => e.art === 'google')

  const setzen = (auftrag, upd, text) => {
    const vorher = Object.fromEntries(Object.keys(upd).map((k) => [k, auftrag[k] ?? null]))
    return run(async () => {
      // Nur, wenn der Termin noch dort liegt, wo er hier zu sehen war. Zurück genauso: nicht über die Änderung eines Kollegen hinweg
      await q(nurWenn(supabase.from('auftrag').update(upd).eq('id', auftrag.id), vorher)).finally(state.reload)
      setFrisch(auftrag.id); setTimeout(() => setFrisch((x) => (x === auftrag.id ? null : x)), 2500)
    }, { text, zurueck: () => run(() => q(nurWenn(supabase.from('auftrag').update(vorher).eq('id', auftrag.id), upd)).finally(state.reload), 'Termin ist wieder wie vorher') })
  }
  const kz = (a) => a.fahrzeug?.kennzeichen || a.auftragsnr
  const verschieben = (a, termin, buehneId, dauer) => setzen(a, { termin: termin.toISOString(), buehne_id: buehneId, ...(dauer ? { dauer_min: dauer } : {}) }, `${kz(a)} → ${datum(termin)}, ${uhr(termin)} Uhr`)

  // Konflikte: zwei Aufträge gleichzeitig auf einem Platz
  const konflikte = new Set()
  if (roh) {
    const proPlatz = {}
    roh.auftraege.filter((a) => a.buehne_id).forEach((a) => (proPlatz[a.buehne_id] ||= []).push(a))
    Object.values(proPlatz).forEach((liste) => liste.forEach((a, i) => liste.slice(i + 1).forEach((b) => {
      const a0 = new Date(a.termin), a1 = new Date(a0.getTime() + a.dauer_min * 60000), b0 = new Date(b.termin), b1 = new Date(b0.getTime() + b.dauer_min * 60000)
      if (a0 < b1 && b0 < a1) { konflikte.add(a.id); konflikte.add(b.id) }
    })))
  }

  const finden = (id) => id.startsWith('anfrage:') ? roh?.anfragen.map((t) => ({ ...t, anfrage: t, termin: t.start })).find((t) => `anfrage:${t.id}` === id)
    : [...(roh?.auftraege || []), ...(roh?.ohne || [])].find((x) => x.id === id)
  const mittag = (k) => tagStart(`${k}T12:00:00Z`)
  const name = (a) => a.anfrage ? a.kennzeichen || a.name : kz(a)
  const platzName = (id) => roh?.buehnen.find((b) => b.id === id)?.name || 'ohne Platz'
  /** Neue Uhrzeit = Oberkante der gezogenen Karte im Raster */
  const minuteBei = (z) => Math.min(fenster[1] - raster, Math.max(fenster[0], fenster[0] + Math.round((z.y - z.dy - z.el.getBoundingClientRect().top) / PPM / raster) * raster))
  /** Ziel lesen: buehne:… und woche:… haben eine Uhrzeit (Höhe im Raster), tag:… und platz:… nicht */
  const zielVon = (a, z) => {
    const art = z.id.split(':')[0], wert = z.id.slice(art.length + 1)
    if (art === 'buehne') return { tag, min: minuteBei(z), platz: wert }
    if (art === 'woche') return { tag: mittag(wert), min: minuteBei(z), platz: a.buehne_id }
    if (art === 'tag') return { tag: mittag(wert), platz: a.buehne_id }
    if (art === 'platz' && wert !== 'ohne') return { tag: a.termin ? tagStart(a.termin) : tag, min: a.termin ? minutenAmTag(new Date(a.termin)) : undefined, platz: wert }
    return { ohne: true }
  }
  const hinlegen = async (a, w) => {
    const neu = zeitAmTag(w.tag, w.min)
    if (!a.anfrage) {
      if (a.termin && neu.getTime() === new Date(a.termin).getTime() && (w.platz || null) === (a.buehne_id || null)) return
      return verschieben(a, neu, w.platz || null)
    }
    // Online-Anfrage auf einen Platz gezogen: Auftrag anlegen, Zeit übernehmen, dann die Bestätigung an den Kunden anbieten
    if (!(await dialog.confirm(`Anfrage von ${a.anfrage.name} annehmen: ${tagText(neu)}, ${uhr(neu)} Uhr${w.platz ? `, ${platzName(w.platz)}` : ''}?`, { ok: 'Auftrag anlegen', title: 'Termin einplanen' }))) return false
    await run(async () => {
      const id = await terminZuAuftrag(a.anfrage, firma, toast)
      await q(supabase.from('auftrag').update({ termin: neu.toISOString(), ...(w.platz ? { buehne_id: w.platz } : {}) }).eq('id', id))
      state.reload(); setFrisch(id)
      setAnfrage({ ...a.anfrage, start: neu.toISOString(), auftragId: id })
    }, 'Auftrag angelegt')
  }
  const [zug, ziehen] = useZiehen((id, z) => {
    const a = finden(id); if (!a) return
    const w = zielVon(a, z)
    if (w.ohne) { if (!a.anfrage && a.buehne_id) setzen(a, { buehne_id: null }, `${kz(a)}: ohne Platz`); return }
    if (w.min === undefined) {
      if (!z.id.startsWith('platz:') && a.termin && isoDatum(new Date(a.termin)) === isoDatum(w.tag)) return   // auf dem eigenen Tag losgelassen
      setWann({ a, ...w }); return
    }
    hinlegen(a, w)
  }, { stufe: (ziel) => (/^(buehne|woche):/.test(ziel) ? raster * PPM : 0), text: (id, z) => {
    const a = finden(id); if (!a) return ''
    const w = zielVon(a, z)
    if (w.ohne) return a.anfrage ? '' : 'Ohne Platz'
    if (w.min === undefined) return `${tagText(w.tag)}, Uhrzeit kommt gleich`
    return z.id.startsWith('woche:') ? `${tagText(w.tag)}, ${hm(w.min)} Uhr` : `${platzName(w.platz)}, ${hm(w.min)} Uhr`
  } })
  // Vorschau im Raster: Hier landet der Termin
  const hier = (() => {
    const a = zug?.ziel && /^(buehne|woche):/.test(zug.ziel.id) && finden(zug.id)
    if (!a) return null
    const von = minuteBei(zug.ziel)
    return { ziel: zug.ziel.id, von, bis: von + Number(a.dauer_min || 60) }
  })()
  const oeffnen = (x) => {
    if (x.art === 'termin') setBearbeiten(x.daten)
    else if (x.art === 'anfrage') setAnfrage(x.daten)
    else if (x.art === 'google') setFremd(x.daten)
    else nav(x.art === 'abholung' ? `/auftraege/${x.daten.id}` : '/leihwagen')
  }
  const neuAm = (t) => {
    const z = firma?.termin_zeiten?.[String(((wochentag(t) + 6) % 7) + 1)]
    setNeu({ termin: zeitAmTag(t, z ? minuten(z[0]) : 480), buehne_id: platz && platz !== 'ohne' ? platz : null })
  }
  const zumTag = (t) => { setTag(t); setAnsicht('tag') }
  const gemeinsam = { von, bis, jeTag, konflikte, buehnen: d?.buehnen, zeiten: firma?.termin_zeiten, auftraege: d?.auftraege, onTag: zumTag, onEintrag: oeffnen, zug, ziehen, onNeu: neuAm }
  const rasterWerte = { teile: roh?.teile, fenster, raster, konflikte, zug, ziehen, hier, frisch, onDauer: (a, m) => setzen(a, { dauer_min: m }, `${kz(a)}: ${m} Minuten`), onTermin: setBearbeiten, onAnfrage: setAnfrage, onGoogle: oeffnen,
    onLeer: (s, min) => setNeu({ termin: zeitAmTag(s.tag, min), buehne_id: s.buehne || (platz && platz !== 'ohne' ? platz : null) }) }
  // Autos, die noch auf keiner Bühne stehen: von hier in den Plan ziehen
  // Am Tag auch fertige oder kurzfristig angelegte Termine ohne Platz zeigen: Sonst fehlen sie in der Bühnenansicht ganz
  const nurHier = ansicht === 'tag' && platz !== 'ohne' ? (roh?.auftraege || []).filter((a) => !a.buehne_id && !(d?.ohne || []).some((x) => x.id === a.id)) : []
  const wartet = [...nurHier, ...(d?.ohne || [])].filter((a) => ansicht === 'tag' || !a.termin || new Date(a.termin) < von)
  const ohnePlatz = d && (ansicht === 'tag' || wartet.length > 0) && (
    <div data-ziel="ohne" className={`plan-ohne-huelle ${zug?.ziel?.id === 'ohne' ? 'ueber' : ''}`}><Card title={`${ansicht === 'tag' ? 'Ohne Platz' : 'Noch nicht eingeplant'} (${wartet.length})`} className="plan-ohne">
      <p className="muted">In den Plan ziehen oder antippen. Mit dem Finger kurz halten, dann ziehen.<span className="nur-maus"> Tastatur: Leertaste, Pfeile, Enter.</span></p>
      <div className="plan-ohne-liste">
        {wartet.map((a) => (
          <button key={a.id} className={`plan-karte ziehbar ${zug?.id === a.id ? 'weg' : ''}`} onPointerDown={(e) => ziehen(e, a.id, kz(a))} onClick={() => setBearbeiten({ ...a, termin: a.termin || zeitAmTag(tag, fenster[0] + 60).toISOString() })}>
            <b>{kz(a)}</b>
            <span className="muted eine-zeile">{a.kunde?.anzeigename}{a.termin ? ` · ${datum(a.termin)} ${uhr(a.termin)}` : ''}</span>
            <span className="eine-zeile">{(a.kundenwunsch || '').split('\n')[0]}</span>
          </button>
        ))}
      </div>
      {!wartet.length && <div className="muted">Alles verplant ✔</div>}
    </Card></div>
  )

  return (
    <>
      <div className="plan-kopf">
        <div className="actions">
          <Btn onClick={() => setTag(blaettern(ansicht, tag, -1))} aria-label="zurück">‹</Btn>
          <Btn onClick={() => setTag(tagStart(new Date()))}>Heute</Btn>
          <Btn onClick={() => setTag(blaettern(ansicht, tag, 1))} aria-label="weiter">›</Btn>
          <input type="date" value={isoDatum(tag)} onChange={(e) => e.target.value && setTag(new Date(ausLokal(e.target.value + 'T00:00')))} style={{ width: 'auto' }} aria-label="Datum" />
        </div>
        <h2 style={{ margin: 0 }}>{ansicht === 'woche' ? `KW ${kalenderwoche(von)} · ${datum(von)} – ${datum(plusTage(bis, -1))}` : ansicht === 'monat' ? tag.toLocaleDateString('de-DE', { month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' }) : ansicht === 'agenda' ? `${datum(von)} – ${datum(plusTage(bis, -1))}` : `${tagText(tag)}${feiertag(tag) ? ` · ${feiertag(tag)}` : ''}`}</h2>
        <div className="actions">
          <div className="tabs" role="group" aria-label="Kalenderansicht">{ANSICHTEN.map(([k, l]) => <button key={k} aria-pressed={ansicht === k} className={ansicht === k ? 'aktiv' : ''} onClick={() => setAnsicht(k)}>{l}</button>)}</div>
          <Btn variant="primary" onClick={() => neuAm(ansicht === 'monat' && isoDatum().startsWith(isoDatum(tag).slice(0, 7)) ? tagStart(new Date()) : tag)}>+ Termin</Btn>
        </div>
      </div>
      {ansicht !== 'tag' && <div className="kal-filter">
        {ansicht !== 'tag' && <div className="plan-plaetze" role="group" aria-label="Bühnen">
          <button type="button" aria-pressed={!platz} onClick={() => setPlatz('')}><b>Alle</b></button>
          {[...(roh?.buehnen || []), { id: 'ohne', name: 'Ohne Platz' }].map((b) => {
            const n = (roh?.auftraege || []).filter((a) => (a.buehne_id || 'ohne') === b.id).length
            return <button key={b.id} type="button" data-ziel={`platz:${b.id}`} className={zug?.ziel?.id === `platz:${b.id}` ? 'ueber' : ''} aria-pressed={platz === b.id} onClick={() => setPlatz(platz === b.id ? '' : b.id)}><b>{b.name}</b> <small>{n}</small></button>
          })}
        </div>}
        {g.aktiv.length > 0 && <label><input type="checkbox" checked={zeigGoogle} disabled={Boolean(platz)} onChange={(e) => setZeigGoogle(e.target.checked)} /> Google Kalender</label>}
        {!['tag', 'liste'].includes(ansicht) && <label><input type="checkbox" checked={extra} disabled={Boolean(platz)} onChange={(e) => setExtra(e.target.checked)} /> Leihwagen und Abholungen</label>}
        {!['tag', 'liste'].includes(ansicht) && <span className="kal-legende"><i className="st-angenommen" />geplant <i className="st-in_arbeit" />in Arbeit <i className="st-fertig" />fertig <i className="art-anfrage" />Anfrage{g.aktiv.length > 0 && <> <i className="art-google" />Google</>}</span>}
      </div>}
      {(anfragenZahl > 0 || konflikte.size > 0) && <div className="kal-hinweise">
        {anfragenZahl > 0 && <button type="button" className="kal-hinweis" onClick={zuAnfragen}>{anfragenZahl} neue Online-{anfragenZahl === 1 ? 'Anfrage' : 'Anfragen'} bestätigen ›</button>}
        {konflikte.size > 0 && <details className="kal-hinweis rot"><summary>{konflikte.size} Termine doppelt belegt</summary>
          {roh.auftraege.filter((a) => konflikte.has(a.id)).map((a) => <button key={a.id} type="button" className="link" onClick={() => setBearbeiten(a)}>{a.fahrzeug?.kennzeichen || a.auftragsnr} · {datum(a.termin)}, {uhr(a.termin)}</button>)}
        </details>}
      </div>}
      {aktuell && roh.abwesend.length > 0 && <p className="nicht-da"><b>Nicht da:</b> {roh.abwesend.map((a) => <span key={a.name}>{a.name}{a.wann && <small> {a.wann}</small>}</span>)}</p>}
      <Loading state={state} />
      <Luecken fehlt={roh?.fehlt} nochmal={state.reload} />
      {ansicht !== 'tag' && ohnePlatz}
      {d && ansicht === 'liste' && (
        <Card title={`Termine am Tag (${d.auftraege.length + d.anfragen.length})`}>
          <div className="agenda-liste">
            {heuteGoogle.map((e) => <button key={e.schluessel} type="button" className="agenda-zeile" onClick={() => oeffnen(e)}><span className="mono">{e.ganz ? 'Tag' : uhr(e.zeit)}</span><span><b>{e.titel}</b>{e.sub && <small>{e.sub}</small>}</span><span>Google</span></button>)}
            {[...d.auftraege.map(a => ({ a, zeit: a.termin })), ...d.anfragen.map(t => ({ t, zeit: t.start }))].sort((a,b) => new Date(a.zeit) - new Date(b.zeit)).map(({a,t,zeit}) => (
              <button key={a ? `a-${a.id}` : `t-${t.id}`} className={`agenda-zeile ziehbar ${a && konflikte.has(a.id) ? 'konflikt' : ''} ${zug && zug.id === (a ? a.id : `anfrage:${t.id}`) ? 'weg' : ''}`}
                onPointerDown={!a || a.status !== 'abgerechnet' ? (e) => ziehen(e, a ? a.id : `anfrage:${t.id}`, a ? kz(a) : t.kennzeichen || t.name) : undefined} onClick={() => a ? setBearbeiten(a) : setAnfrage(t)}>
                <span className="mono">{uhr(zeit)}</span>
                <span><b>{a ? a.fahrzeug?.kennzeichen || a.auftragsnr : t.kennzeichen || t.name}</b><small>{a ? a.kunde?.anzeigename : t.leistung}</small><small>{a ? d.buehnen.find(b => b.id === a.buehne_id)?.name || 'Ohne Platz' : 'Online-Anfrage'} · {a?.dauer_min || t?.dauer_min || 60} Min.</small></span>
                <span>{a ? STATUS_TEXT[a.status] : 'Neu'}{a && <TeilePunkt t={d.teile.get(a.id)} kurz />}</span>
              </button>
            ))}
            {!d.auftraege.length && !d.anfragen.length && <p className="muted">Keine Termine an diesem Tag.</p>}
          </div>
        </Card>
      )}
      {d && ansicht === 'tag' && (
        <div className="plan-layout">
          {ohnePlatz}
          <Zeitraster {...rasterWerte} name="Bühnenplan" spalten={[
            ...d.buehnen.map((b) => ({ ziel: `buehne:${b.id}`, tag, buehne: b.id, zeiten, heute: istHeute(tag), anfragen: [], auftraege: d.auftraege.filter((a) => a.buehne_id === b.id),
              kopf: <><b>{b.name}</b><span className="muted"> · {d.auftraege.filter((a) => a.buehne_id === b.id).length}</span></> })),
            ...(d.anfragen.length ? [{ ziel: 'anfragen', zu: true, tag, auftraege: [], anfragen: d.anfragen, kopf: <b>Anfragen</b> }] : []),
            ...(heuteGoogle.length ? [{ ziel: 'google', zu: true, tag, auftraege: [], anfragen: [], fremd: heuteGoogle.filter((e) => !e.ganz),
              kopf: <><b>Google</b>{heuteGoogle.filter((e) => e.ganz).map((e) => <button key={e.schluessel} type="button" className="kal-eintrag art-google" onClick={() => oeffnen(e)}><b>{e.titel}</b></button>)}</> }] : []),
          ]} />
          {!d.buehnen.length && <p className="hinweis">Noch keine Bühne angelegt. {zuEinrichten ? <Btn onClick={zuEinrichten}>Bühnen einrichten</Btn> : 'Das macht ein Chef unter Terminplan → Buchung einrichten.'}</p>}
        </div>
      )}
      <GoogleStand g={g} />{/* unter dem Plan: Sie kommt etwas später und darf ihn nicht verschieben */}
      <ZugSchild zug={zug} />
      {d && !state.loading && !state.error && ['tag', 'liste'].includes(ansicht) && <details className="card aufklapp"><summary>Freie Termine finden</summary>
        <div className="form">
          <label className="field">Arbeitsdauer (Min.)<input type="number" min="1" max="720" value={suchdauer} onChange={e => setSuchdauer(Number(e.target.value))}/></label>
          <label className="field">Puffer (Min.)<input type="number" min="0" max="120" value={suchpuffer} onChange={e => setSuchpuffer(Number(e.target.value))}/></label>
        </div>
        {!zeiten ? <p className="muted">Keine Öffnungszeiten für diesen Tag hinterlegt.</p> : (() => {
          const belegt = [...heuteGoogle.filter((e) => e.daten.sperrt && e.daten.belegt).map((e) => ({ start: minutenAmTag(e.zeit), ende: minutenAmTag(e.zeit) + Math.ceil((e.ende - e.zeit) / 60000) })), ...roh.auftraege.map(a => ({ buehne_id:a.buehne_id, start:minutenAmTag(new Date(a.termin)), ende:minutenAmTag(new Date(a.termin))+Number(a.dauer_min || 60) })), ...d.anfragen.map(a => ({ start:minutenAmTag(new Date(a.start)), ende:minutenAmTag(new Date(a.start))+Number(a.dauer_min || 60) }))]
          const slots = freieTermine({beginn:minuten(zeiten[0]), ende:minuten(zeiten[1]), dauer:suchdauer, puffer:suchpuffer, raster:Number(raster), buehnen:roh.buehnen, belegt, fruehestens:isoDatum(tag) < isoDatum(new Date()) ? 1440 : isoDatum(tag) === isoDatum(new Date()) ? minutenAmTag(new Date())+1 : 0})
          return <><p className="muted">Unverbindliche Vorschläge aus geladenen Terminen. Unzugeordnete Aufträge und Online-Anfragen blockieren vorsorglich alle Bühnen. Vor Buchung erneut prüfen.</p>{!slots.length ? <p>Kein passendes Zeitfenster gefunden.</p> : <div className="chips">{slots.slice(0,12).map(s => <button key={`${s.buehne_id}-${s.start}`} className="chip" onClick={() => setNeu({termin:zeitAmTag(tag,s.start),buehne_id:s.buehne_id,dauer_min:suchdauer})}>{hm(s.start)}–{hm(s.ende)} · {s.name}</button>)}</div>}</>
        })()}
      </details>}
      {roh?.auftraege.length >= 1000 && <p className="hinweis">Sehr viele Termine: Es werden nur die ersten 1000 angezeigt.</p>}
      {d && aktuell && ansicht === 'woche' && <WocheAnsicht {...gemeinsam} rasterWerte={rasterWerte} />}
      {d && aktuell && ansicht === 'monat' && <MonatAnsicht {...gemeinsam} tag={tag} plaetze={d.buehnen.length} />}
      {d && aktuell && ansicht === 'agenda' && <AgendaAnsicht {...gemeinsam} />}
      {bearbeiten && <TerminBearbeiten a={bearbeiten} teile={roh?.teile?.get(bearbeiten.id)} buehnen={roh?.buehnen || []} onClose={() => setBearbeiten(null)}
        onSave={(t, b, dauer) => { verschieben(bearbeiten, t, b, dauer); setBearbeiten(null) }} onOpen={() => nav(`/auftraege/${bearbeiten.id}`)}
        onCheckin={() => nav(`/checkin?auftrag=${bearbeiten.id}`)} />}
      {anfrage && <AnfrageSchnell t={anfrage} firma={firma} onClose={() => setAnfrage(null)} zuAnfragen={() => { setAnfrage(null); zuAnfragen() }}
        onAngelegt={() => state.reload()} />}
      {wann && <WannDialog {...wann} name={name(wann.a)} platzName={wann.platz && platzName(wann.platz)} zeiten={firma?.termin_zeiten?.[String(((wochentag(wann.tag) + 6) % 7) + 1)]} raster={raster}
        belegt={wann.platz ? (roh?.auftraege || []).filter((x) => x.id !== wann.a.id && x.buehne_id === wann.platz && isoDatum(new Date(x.termin)) === isoDatum(wann.tag)).map((x) => { const v = minutenAmTag(new Date(x.termin)); return { von: v, bis: v + Number(x.dauer_min || 60) } }) : []}
        onClose={() => setWann(null)} onWahl={(min) => { setWann(null); hinlegen(wann.a, { ...wann, min }) }} />}
      {fremd && <GoogleTermin t={fremd} onClose={() => setFremd(null)} />}
      {neu && <NeuerAuftrag vorgabe={neu} onClose={() => setNeu(null)} onSaved={() => { setNeu(null); state.reload() }} />}
    </>
  )
}

/** Auf einen Tag gezogen (Monat, Agenda): Dort sieht man keine Uhrzeiten, also kurz fragen */
function WannDialog({ a, tag, name, platzName, zeiten, raster, belegt, onClose, onWahl }) {
  const alt = a.termin ? minutenAmTag(new Date(a.termin)) : null
  const [frei, setFrei] = useState(alt == null ? '' : hm(alt))
  return (
    <Modal title={`${name}: ${tagText(tag)}`} onClose={onClose}
      footer={<><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" disabled={!frei} onClick={() => onWahl(minuten(frei))}>Einplanen</Btn></>}>
      <p style={{ marginTop: 0 }}>Um wie viel Uhr?{platzName ? ` (${platzName})` : ''}{alt != null && ` Bisher ${hm(alt)} Uhr.`}</p>
      <div className="wann-zeiten">
        {uhrzeiten({ zeiten, raster, dauer: Number(a.dauer_min || 60), belegt }).map((u) => (
          <button key={u.min} type="button" className={`chip ${u.belegt ? 'belegt' : ''} ${u.min === alt ? 'an' : ''}`} onClick={() => onWahl(u.min)}>{hm(u.min)}{u.belegt && <small>belegt</small>}</button>
        ))}
      </div>
      <Field label="Andere Uhrzeit"><UhrEin value={frei} onChange={(e) => setFrei(e.target.value)} /></Field>
    </Modal>
  )
}

function TerminBearbeiten({ a, teile, buehnen, onClose, onSave, onOpen, onCheckin }) {
  const [termin, setTermin] = useState(lokalInput(a.termin))
  const [platz, setPlatz] = useState(a.buehne_id || '')
  const [dauer, setDauer] = useState(a.dauer_min || 60)
  const dialog = useDialog()
  const sichern = async () => { const t = new Date(ausLokal(termin)); if (await terminFragen(dialog, { termin: termin === lokalInput(a.termin) && isoDatum(t) < isoDatum() ? null : t, dauer: Number(dauer), platz, ohne: a.id })) onSave(t, platz || null, Number(dauer)) }
  return (
    <Modal title={`${a.fahrzeug?.kennzeichen || a.auftragsnr} · ${a.kunde?.anzeigename || ''}`} onClose={onClose}
      footer={<>{a.status === 'angenommen' && onCheckin && <Btn onClick={onCheckin}><Icon name="pkw" /> Check-in</Btn>}<Btn onClick={onOpen}>Auftrag öffnen</Btn><Btn onClick={onClose}>Abbrechen</Btn><Btn variant="primary" disabled={!termin} onClick={sichern}>Speichern</Btn></>}>
      {a.kundenwunsch && <p className="notizen">{a.kundenwunsch}</p>}
      {teile && <p><TeilePunkt t={teile} /> <span className="muted">{teile.genau}</span></p>}
      <div className="form">
        <Field label="Termin"><ZeitpunktEin value={termin} onChange={(e) => setTermin(e.target.value)} /></Field>
        <Field label="Platz">
          <select value={platz} onChange={(e) => setPlatz(e.target.value)}>
            <option value="">— ohne Platz —</option>
            {buehnen.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </Field>
        <Field label="Dauer">
          <select value={dauer} onChange={(e) => setDauer(e.target.value)}>
            {[15, 30, 45, 60, 90, 120, 150, 180, 240, 360, 480].map((m) => <option key={m} value={m}>{m < 60 ? `${m} Min.` : `${m / 60} Std.`.replace('.5', ',5')}</option>)}
          </select>
        </Field>
      </div>
    </Modal>
  )
}

/* =====================================================================
   Online-Anfragen
   ===================================================================== */
export function bestaetigungsText(t, firma, ja = true) {
  const wann = `${zeitText(t.start, { weekday: 'long', day: 'numeric', month: 'long' })} um ${uhr(t.start)} Uhr`
  const adr = [firma?.strasse, [firma?.plz, firma?.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ')
  return ja
    ? `Hallo ${t.name},\n\nIhr Termin ist bestätigt: ${wann} – ${t.leistung}${t.kennzeichen ? ` (${t.kennzeichen})` : ''}.\n${adr ? `Adresse: ${adr}\n` : ''}Falls etwas dazwischenkommt, bitte kurz Bescheid geben${firma?.telefon ? `: ${firma.telefon}` : ''}.\n\nViele Grüße\n${firma?.name || ''}`
    : `Hallo ${t.name},\n\nleider klappt ${wann} bei uns nicht. Rufen Sie uns gerne an${firma?.telefon ? ` (${firma.telefon})` : ''} oder buchen Sie online einen anderen Termin: ${terminLink()}\n\nViele Grüße\n${firma?.name || ''}`
}

/** Terminanfrage → Auftrag (Kunde/Fahrzeug werden gefunden oder angelegt, Platz gesucht); liefert die Auftrags-ID */
async function terminZuAuftrag(t, firma, toast) {
  const r = await rpc('termin_uebernehmen', { p_anfrage: t.id }), id = typeof r === 'string' ? r : r?.termin_uebernehmen
  // Aktionstag: Der Kunde hat zum Festpreis gebucht, also steht genau der im Auftrag. Der Auftrag ist schon angelegt: Fehlt nur der Preis, wird das gemeldet
  try {
    const [{ aktionstag: ak }] = await q(supabase.from('termin_anfrage').select('aktionstag(leistung, festpreis_brutto)').eq('id', t.id))
    const p = festpreisPosition(ak, satzVon(firma), t.id, id)
    if (p) await q(supabase.from('auftragsposition').insert(p))
  } catch (e) { toast.err(`Auftrag angelegt, aber der Festpreis fehlt noch. Bitte von Hand eintragen. (${e.message})`) }
  return id
}

/** Klick auf eine Anfrage im Plan: mit einem Klick als Auftrag anlegen – Check-in gleich oder später */
function AnfrageSchnell({ t, firma, onClose, zuAnfragen, onAngelegt }) {
  const nav = useNavigate()
  const [run, busy] = useAction(), toast = useToast()
  const [auftragId, setAuftragId] = useState(t.auftragId || null)   // schon beim Ziehen in den Plan angelegt
  const anlegen = (checkin) => run(async () => {
    const id = await terminZuAuftrag(t, firma, toast)
    onAngelegt?.()
    if (checkin && id) { nav(`/checkin?auftrag=${id}`); return }
    setAuftragId(id)
  }, checkin ? undefined : 'Auftrag angelegt')
  if (auftragId) return <AntwortSenden t={t} ja firma={firma} auftragId={auftragId} onClose={onClose}
    onOpen={() => nav(`/auftraege/${auftragId}`)} onCheckin={() => nav(`/checkin?auftrag=${auftragId}`)} />
  return (
    <Modal title={`Anfrage: ${t.kennzeichen || t.name}`} onClose={onClose}
      footer={<><Btn onClick={zuAnfragen}>Alle Anfragen</Btn><Btn onClick={() => anlegen(true)} disabled={busy}>Anlegen + Check-in</Btn>
        <Btn variant="primary" onClick={() => anlegen(false)} disabled={busy}>Als Auftrag anlegen</Btn></>}>
      <p><b>{zeitText(t.start, { weekday: 'long', day: '2-digit', month: '2-digit' })} {uhr(t.start)}</b> · {t.dauer_min} Min. · {t.leistung}</p>
      <p>{t.name}{t.kennzeichen ? ` · ${t.kennzeichen}` : ''}{t.fahrzeug ? ` · ${t.fahrzeug}` : ''}{t.telefon ? ` · ${t.telefon}` : ''}</p>
      {t.notiz && <p className="notizen">{t.notiz}</p>}
      <p className="muted" style={{ fontSize: '.85rem' }}>Kunde und Fahrzeug werden gefunden oder neu angelegt, ein freier Platz wird gesucht. Den Check-in (Fotos, km, Unterschrift) kannst du jetzt oder später machen – z. B. aus dem Plan oder der Halle.</p>
    </Modal>
  )
}

function Anfragen({ onChange }) {
  const nav = useNavigate()
  const { firma } = useFirma()
  const [run, busy] = useAction(), toast = useToast()
  const dialog = useDialog()
  const [antwort, setAntwort] = useState(null)
  const [alle, setAlle] = useState(false)
  const state = useLoad(() => {
    let s = supabase.from('termin_anfrage').select('*').order('start')
    if (!alle) s = s.eq('status', 'neu')
    else s = s.gte('erstellt_am', new Date(Date.now() - 60 * 86400000).toISOString())
    return q(s)
  }, [alle])

  const uebernehmen = (t) => run(async () => {
    const auftragId = await terminZuAuftrag(t, firma, toast)
    state.reload(); onChange?.()
    setAntwort({ t, ja: true, auftragId })
  }, 'Termin übernommen – Auftrag angelegt')
  const ablehnen = (t) => run(async () => {
    if (!(await dialog.confirm(`Anfrage von ${t.name} (${datum(t.start)} ${uhr(t.start)}) ablehnen?`, { ok: 'Ablehnen', danger: true }))) return false
    await q(supabase.from('termin_anfrage').update({ status: 'abgelehnt', bearbeitet_am: new Date().toISOString() }).eq('id', t.id).eq('status', 'neu')).catch((e) => { state.reload(); throw e })
    state.reload(); onChange?.()
    setAntwort({ t, ja: false })
  })

  return (
    <>
      <div className="toolbar">
        <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={alle} onChange={(e) => setAlle(e.target.checked)} /> Auch bearbeitete (60 Tage)</label>
        <span className="muted">Buchungsseite: <a href="#/termin" target="_blank" rel="noreferrer">{terminLink()}</a></span>
      </div>
      <Card>
        <Loading state={state} />
        <Table rows={state.data} empty="Keine offenen Anfragen 🎉" cols={[
          { key: 'start', label: 'Wunschtermin', render: (t) => <><b>{zeitText(t.start, { weekday: 'short', day: '2-digit', month: '2-digit' })} {uhr(t.start)}</b><div className="muted">{t.dauer_min} Min.</div></> },
          { key: 'leistung', label: 'Leistung', render: (t) => <>{t.leistung}{t.notiz && <div className="muted">{t.notiz}</div>}</> },
          { key: 'name', label: 'Kunde', render: (t) => <>{t.name}<div className="muted">{[t.kennzeichen, t.fahrzeug].filter(Boolean).join(' · ')}</div></> },
          { key: 'kontakt', label: 'Kontakt', render: (t) => <>{t.telefon && <div><a href={`tel:${tel(t.telefon)}`}>{t.telefon}</a></div>}{t.email && <div className="muted">{t.email}</div>}</> },
          { key: 'aktion', label: '', align: 'r', render: (t) => t.status === 'neu'
            ? <div className="actions" style={{ justifyContent: 'flex-end' }}><Btn className="small danger" onClick={() => ablehnen(t)} disabled={busy}>Ablehnen</Btn><Btn className="small" variant="primary" onClick={() => uebernehmen(t)} disabled={busy}>✔ Übernehmen</Btn></div>
            : t.status === 'bestaetigt' ? <Btn className="small" onClick={() => nav(`/auftraege/${t.auftrag_id}`)}>Auftrag →</Btn> : <Badge>abgelehnt</Badge> },
        ]} />
      </Card>
      {antwort && <AntwortSenden {...antwort} firma={firma} onClose={() => setAntwort(null)} onOpen={() => nav(`/auftraege/${antwort.auftragId}`)}
        onCheckin={() => nav(`/checkin?auftrag=${antwort.auftragId}`)} />}
    </>
  )
}

function AntwortSenden({ t, ja, firma, onClose, onOpen, onCheckin, auftragId }) {
  const [text, setText] = useState(bestaetigungsText(t, firma, ja))
  const betreff = ja ? `Terminbestätigung ${datum(t.start)} ${uhr(t.start)} Uhr` : 'Ihre Terminanfrage'
  return (
    <Modal title={ja ? '✔ Übernommen – Kunde Bescheid geben' : 'Kunde Bescheid geben'} onClose={onClose}
      footer={<>{ja && auftragId && onCheckin && <Btn onClick={onCheckin}><Icon name="pkw" /> Check-in starten</Btn>}{ja && auftragId && <Btn onClick={onOpen}>Auftrag öffnen</Btn>}<Btn onClick={onClose}>Fertig</Btn></>}>
      <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} aria-label="Nachricht" />
      <div className="halle-knoepfe zwei" style={{ marginTop: 12 }}>
        {t.telefon && <a className="btn" href={`https://wa.me/${waNr(t.telefon)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Icon name="chat" /> WhatsApp</a>}
        {t.telefon && <a className="btn" href={`sms:${tel(t.telefon)}?&body=${encodeURIComponent(text)}`}><Icon name="mail" /> SMS</a>}
        {t.email && <a className="btn" href={`mailto:${t.email}?subject=${encodeURIComponent(betreff)}&body=${encodeURIComponent(text)}`}><Icon name="mail" /> E-Mail</a>}
        {t.telefon && <a className="btn" href={`tel:${tel(t.telefon)}`}><Icon name="telefon" /> Anrufen</a>}
      </div>
    </Modal>
  )
}

/* =====================================================================
   Aktionstage
   ===================================================================== */
const LEER_AKTION = { titel: 'Ölwechsel-Freitag', leistung: 'Ölwechsel inkl. bis 5 l Markenöl, Filter und Entsorgung', von: '08:00', bis: '16:00', raster_min: 30, plaetze_je_slot: 1, festpreis_brutto: '', beschreibung: '', oeffentlich: false }

function Aktionstage() {
  const darf = useRechte()
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [form, setForm] = useState(null)
  const [einladen, setEinladen] = useState(null)
  const state = useLoad(async () => {
    const [aktionen, anfragen, auftraege] = await Promise.all([
      q(supabase.from('aktionstag').select('*').order('datum', { ascending: false }).limit(30)),
      q(supabase.from('termin_anfrage').select('id, aktionstag_id, start, name, kennzeichen, status, auftrag_id').not('aktionstag_id', 'is', null).neq('status', 'abgelehnt')),
      q(supabase.from('auftrag').select('id, aktionstag_id, termin, status, kunde(anzeigename), fahrzeug(kennzeichen)').not('aktionstag_id', 'is', null).neq('status', 'storniert')),
    ])
    return aktionen.map((ak) => {
      const slots = Math.floor((minuten(ak.bis) - minuten(ak.von)) / ak.raster_min) * ak.plaetze_je_slot
      const buchungen = [
        ...auftraege.filter((a) => a.aktionstag_id === ak.id).map((a) => ({ id: a.id, start: a.termin, name: a.kunde?.anzeigename, kz: a.fahrzeug?.kennzeichen, art: 'Auftrag' })),
        ...anfragen.filter((x) => x.aktionstag_id === ak.id && !x.auftrag_id).map((x) => ({ id: x.id, start: x.start, name: x.name, kz: x.kennzeichen, art: 'Anfrage' })),
      ].sort((a, b) => new Date(a.start) - new Date(b.start))
      return { ...ak, slots, buchungen }
    })
  })

  const aendern = useAendern()
  const speichern = () => run(async () => {
    const f = form
    if (!f.titel || !f.datum || !f.leistung) throw new Error('Titel, Datum und Leistung ausfüllen')
    if (!(f.von < f.bis)) throw new Error('Die Endzeit muss nach dem Beginn liegen.')
    pruefen([['Abstand der Termine (Minuten)', f.raster_min, zwischen(10, 240)], ['Plätze', f.plaetze_je_slot, zwischen(1, 10)], ['Festpreis', f.festpreis_brutto, zwischen(0, 100000)]])
    const row = { titel: f.titel, datum: f.datum, von: f.von, bis: f.bis, raster_min: Number(f.raster_min), plaetze_je_slot: Number(f.plaetze_je_slot),
      leistung: f.leistung, festpreis_brutto: zahlLesen(f.festpreis_brutto), beschreibung: f.beschreibung || null, oeffentlich: !!f.oeffentlich }
    if (f.id) { if (!(await aendern('aktionstag', row, undefined, state.data.find((x) => x.id === f.id)))) return false }
    else await q(supabase.from('aktionstag').insert(row))
    setForm(null); state.reload()
  }, 'Aktionstag gespeichert')

  const einladenStarten = (ak) => run(async () => {
    const kunden = await q(supabase.from('kunde').select('id, anzeigename, anrede, vorname, nachname, firmenname, typ, email, mobil, telefon, portal_token, portal_bis, ist_kooperationspartner').eq('aktiv', true).eq('erinnerung_ok', true))
    const fz = await q(supabase.from('fahrzeug').select('kunde_id, kennzeichen, marke, modell').eq('aktiv', true))
    const rows = kunden.filter((k) => !k.ist_kooperationspartner).map((k) => {
      const f = fz.find((x) => x.kunde_id === k.id)
      return { ...k, kunde_id: k.id, kunde: k.anzeigename, telefon: k.mobil || k.telefon, kennzeichen: f?.kennzeichen || '', fahrzeug: f ? [f.marke, f.modell].filter(Boolean).join(' ') : '', bezug: `aktion:${ak.id}` }
    })
    const tag = zeitText(ak.datum, { weekday: 'long', day: 'numeric', month: 'long' })
    setEinladen({ rows, vorlage: {
      betreff: `${ak.titel} am ${tag}`,
      text: `{anrede}\n\nam ${tag} ist bei uns ${ak.titel}: ${ak.leistung}${ak.festpreis_brutto ? ` für ${eur(ak.festpreis_brutto)} inkl. MwSt.` : ''}.\n${ak.beschreibung ? ak.beschreibung + '\n' : ''}\nSichern Sie sich Ihre Uhrzeit online – dauert eine Minute:\n${terminLink()}\n\n{signatur}{abmelden}`,
    } })
  })

  const teilen = (ak) => `${ak.titel} am ${datum(ak.datum)}: ${ak.leistung}${ak.festpreis_brutto ? ` für ${eur(ak.festpreis_brutto)}` : ''}. Jetzt Uhrzeit sichern: ${terminLink()}`

  return (
    <>
      <div className="toolbar">{darf('preise') && <Btn variant="primary" onClick={() => setForm({ ...LEER_AKTION, datum: isoDatum(naechsterFreitag()) })}>+ Aktionstag</Btn>}
        <span className="muted">Kunden buchen ihre Uhrzeit selbst auf der Buchungsseite.</span></div>
      <Loading state={state} />
      {state.data?.length === 0 && <div className="info">Noch kein Aktionstag. Idee: ein fester „Ölwechsel-Freitag“ mit Festpreis – Kunden buchen online, du arbeitest den Tag am Stück ab.</div>}
      <div className="grid2">
        {(state.data || []).map((ak) => {
          const vergangen = ak.datum < isoDatum()
          const proz = ak.slots ? Math.round((ak.buchungen.length / ak.slots) * 100) : 0
          return (
            <Card key={ak.id} title={<>{ak.titel} {vergangen ? <Badge>vorbei</Badge> : ak.oeffentlich ? <Badge color="gruen">online buchbar</Badge> : <Badge color="gelb">nicht öffentlich</Badge>}</>}
              actions={!vergangen && darf('preise') && <Btn className="small" onClick={() => setForm({ ...ak, von: ak.von.slice(0, 5), bis: ak.bis.slice(0, 5), festpreis_brutto: ak.festpreis_brutto ?? '' })}>Bearbeiten</Btn>}>
              <div className="muted">{zeitText(ak.datum, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · {ak.von.slice(0, 5)}–{ak.bis.slice(0, 5)} Uhr</div>
              <p style={{ margin: '8px 0' }}>{ak.leistung}{ak.festpreis_brutto ? <b> · {eur(ak.festpreis_brutto)}</b> : ''}</p>
              <div className="zeile-zwischen" style={{ alignItems: 'center' }}><span><b>{ak.buchungen.length}</b> von {ak.slots} Plätzen gebucht</span><span className="muted">{proz} %</span></div>
              <div className="balken" style={{ margin: '6px 0 10px' }}><span style={{ width: `${Math.min(100, proz)}%`, background: 'var(--accent)' }} /></div>
              {ak.buchungen.length > 0 && <ul className="zeitliste">{ak.buchungen.map((b) => <li key={b.id}><span className="mono">{uhr(b.start)}</span><span>{b.kz || ''} {b.name}</span><Badge color={b.art === 'Auftrag' ? 'gruen' : 'gelb'}>{b.art}</Badge></li>)}</ul>}
              <AktionKalkulation ak={ak} firma={firma} />
              {!vergangen && (
                <div className="actions" style={{ marginTop: 12 }}>
                  <Btn className="small" onClick={() => einladenStarten(ak)} disabled={busy}><Icon name="mail" /> Kunden einladen</Btn>
                  <a className="btn small" href={`https://wa.me/?text=${encodeURIComponent(teilen(ak))}`} target="_blank" rel="noreferrer"><Icon name="chat" /> Teilen</a>
                  <Btn className="small" onClick={() => navigator.clipboard?.writeText(teilen(ak))}>Text kopieren</Btn>
                </div>
              )}
            </Card>
          )
        })}
      </div>
      {form && (
        <Modal title={form.id ? 'Aktionstag bearbeiten' : 'Neuer Aktionstag'} onClose={() => setForm(null)} wide
          footer={<>{form.id && <LoeschKnopf art="aktionstag" id={form.id} name={`Aktionstag „${form.titel}“`} onWeg={() => { setForm(null); state.reload() }} />}<Btn onClick={() => setForm(null)}>Abbrechen</Btn><Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn></>}>
          <div className="form">
            {[['titel', 'Titel', 'text'], ['datum', 'Datum', 'date'], ['von', 'Von', 'time'], ['bis', 'Bis', 'time']].map(([k, l, t]) =>
              <Field key={k} label={l}><input type={t} value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></Field>)}
            <Field label="Takt"><select value={form.raster_min} onChange={(e) => setForm({ ...form, raster_min: e.target.value })}>{[15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>alle {m} Min.</option>)}</select></Field>
            <Field label="Autos gleichzeitig"><select value={form.plaetze_je_slot} onChange={(e) => setForm({ ...form, plaetze_je_slot: e.target.value })}>{[1, 2, 3].map((m) => <option key={m} value={m}>{m}</option>)}</select></Field>
            <Field label="Festpreis brutto (€)"><input inputMode="decimal" value={form.festpreis_brutto} onChange={(e) => setForm({ ...form, festpreis_brutto: e.target.value })} placeholder="z. B. 79" /></Field>
            <Field label="Leistung" wide><input value={form.leistung} onChange={(e) => setForm({ ...form, leistung: e.target.value })} /></Field>
            <Field label="Beschreibung (optional)" wide><textarea rows={2} value={form.beschreibung || ''} onChange={(e) => setForm({ ...form, beschreibung: e.target.value })} /></Field>
            <label className="field check"><input type="checkbox" checked={!!form.oeffentlich} onChange={(e) => setForm({ ...form, oeffentlich: e.target.checked })} /> Online buchbar (sofort für Kunden sichtbar)</label>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>{Math.max(0, Math.floor((minuten(form.bis) - minuten(form.von)) / Number(form.raster_min)) * Number(form.plaetze_je_slot))} Plätze an dem Tag.</p>
        </Modal>
      )}
      {einladen && <SammelVersand typ="aktion" rows={einladen.rows} vorlage={einladen.vorlage} onClose={() => setEinladen(null)} onDone={() => {}} />}
    </>
  )
}
function naechsterFreitag() { let d = plusTage(tagStart(new Date()), ((5 - wochentag(new Date()) + 7) % 7) || 7); for (let i = 0; i < 8 && feiertag(d); i++) d = plusTage(d, 7); return d }

/* =====================================================================
   Buchung einrichten
   ===================================================================== */
function BuchungEinrichten() {
  const { firma, reloadFirma: reload } = useFirma()
  const aendern = useAendern()
  const [run, busy] = useAction()
  const dialog = useDialog()
  const merk = useMerkForm('buchung', { termin_online: firma?.termin_online ?? true, termin_zeiten: firma?.termin_zeiten || {}, termin_raster: firma?.termin_raster || 30, termin_vorlauf_std: firma?.termin_vorlauf_std ?? 12, termin_tage: firma?.termin_tage || 28, termin_hinweis: firma?.termin_hinweis || '' }), { f, setF } = merk
  const firmaAendern = useAendern({ ...firma, ...merk.alt })
  const [qr, setQr] = useState(null)
  useEffect(() => { qrDataUrl(terminLink()).then(setQr) }, [])
  const daten = useLoad(async () => {
    const [leistungen, buehnen, ruhe] = await Promise.all([
      q(supabase.from('termin_leistung').select('*').order('sort')),
      q(supabase.from('hebebuehne').select('*').order('sort')),
      q(supabase.from('betriebsruhe').select('*').gte('bis', isoDatum()).order('von')),
    ])
    return { leistungen, buehnen, ruhe }
  })
  const speichern = () => run(async () => {
    const vorlauf = ganzeZahl(f.termin_vorlauf_std, 'Vorlauf in Stunden', 0, 2160), tage = ganzeZahl(f.termin_tage, 'Tage im Voraus', 1, 730)
    for (const [t, z] of Object.entries(f.termin_zeiten)) if (!(z?.[0] < z?.[1])) throw new Error(`${TAGE[t - 1]}: „bis“ muss nach „von“ liegen.`)
    if (vorlauf === null || tage === null) throw new Error('Bitte Vorlauf und Tage im Voraus eintragen')
    if (!(await firmaAendern('firma', { ...f, termin_raster: Number(f.termin_raster), termin_vorlauf_std: vorlauf, termin_tage: tage, termin_hinweis: f.termin_hinweis || null }))) return false
    await reload()   // erst die neuen Werte, dann „gespeichert“
    merk.gespeichert(f)
  }, 'Gespeichert')
  const zeit = (tag, i, v) => setF((x) => { const z = { ...x.termin_zeiten }; z[tag] = [...(z[tag] || ['07:30', '17:00'])]; z[tag][i] = v; return { ...x, termin_zeiten: z } })
  const offen = (tag, an) => setF((x) => { const z = { ...x.termin_zeiten }; if (an) z[tag] = ['07:30', tag === '6' ? '12:00' : '17:00']; else delete z[tag]; return { ...x, termin_zeiten: z } })

  const zeileSpeichern = (tabelle, row, felder) => run(async () => {
    const upd = Object.fromEntries(felder.map((k) => [k, row[k]]))
    if (row.id) { if (!(await aendern(tabelle, upd, undefined, [...daten.data.leistungen, ...daten.data.buehnen].find((x) => x.id === row.id)))) { daten.reload(); return false } }
    else await q(supabase.from(tabelle).insert(upd))
    daten.reload()
    return true
  }, 'Gespeichert')
  const ruheNeu = () => run(async () => {
    const v = await dialog.prompt('Von (TT.MM.JJJJ)', { title: 'Betriebsruhe', label: 'Von' }); if (!v) return false
    const b = await dialog.prompt('Bis (TT.MM.JJJJ)', { title: 'Betriebsruhe', label: 'Bis', value: v }); if (!b) return false
    const iso = (x) => { const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/.exec(x.trim()); if (!m) throw new Error('Datum bitte als TT.MM.JJJJ'); return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` }
    const grund = await dialog.prompt('Grund (optional)', { title: 'Betriebsruhe', label: 'Grund', value: 'Betriebsurlaub' })
    await q(supabase.from('betriebsruhe').insert({ von: iso(v), bis: iso(b), grund: grund || null }))
    daten.reload()
  }, 'Eingetragen')

  return (
    <>
      <div className="grid2">
        <Card title="Online-Buchung" actions={<Btn variant="primary" onClick={speichern} disabled={busy}>Speichern</Btn>}>
          <Ungespeichert {...merk} speichern={speichern} busy={busy} />
          <label className="field check" style={{ paddingTop: 0 }}><input type="checkbox" checked={f.termin_online} onChange={(e) => setF({ ...f, termin_online: e.target.checked })} /> Kunden können online Termine anfragen</label>
          <div className="label">Buchbare Zeiten</div>
          <div className="zeiten-raster">
            {['1', '2', '3', '4', '5', '6', '7'].map((t, i) => {
              const z = f.termin_zeiten[t]
              return (
                <div key={t} className="zeiten-zeile">
                  <label className="field check" style={{ padding: 0 }}><input type="checkbox" checked={!!z} onChange={(e) => offen(t, e.target.checked)} /> {TAGE[i]}</label>
                  {z ? <><UhrEin value={z[0]} onChange={(e) => zeit(t, 0, e.target.value)} aria-label={`${TAGE[i]} von`} /><span>–</span><UhrEin value={z[1]} onChange={(e) => zeit(t, 1, e.target.value)} aria-label={`${TAGE[i]} bis`} /></> : <span className="muted">geschlossen</span>}
                </div>
              )
            })}
          </div>
          <div className="form" style={{ marginTop: 12 }}>
            <Field label="Takt"><select value={f.termin_raster} onChange={(e) => setF({ ...f, termin_raster: e.target.value })}>{[15, 20, 30, 60].map((m) => <option key={m} value={m}>alle {m} Min.</option>)}</select></Field>
            <Field label="Vorlauf (Stunden)" hint="So kurzfristig darf frühestens gebucht werden"><input inputMode="numeric" value={f.termin_vorlauf_std} onChange={(e) => setF({ ...f, termin_vorlauf_std: e.target.value })} /></Field>
            <Field label="Wie weit im Voraus (Tage)"><input inputMode="numeric" value={f.termin_tage} onChange={(e) => setF({ ...f, termin_tage: e.target.value })} /></Field>
            <Field label="Hinweis auf der Buchungsseite" wide><input value={f.termin_hinweis} onChange={(e) => setF({ ...f, termin_hinweis: e.target.value })} placeholder="z. B. Bitte Felgenschloss mitbringen" /></Field>
          </div>
          <p className="muted" style={{ marginBottom: 0, fontSize: '.84rem' }}>Bayerische Feiertage und Betriebsruhe sind automatisch gesperrt. Gebuchte Termine kommen als Anfrage – du bestätigst mit einem Klick.</p>
        </Card>
        <Card title="Buchungsseite für Kunden">
          <div className="girocode">
            {qr && <img src={qr} alt="QR-Code zur Buchungsseite" width="150" height="150" />}
            <div style={{ minWidth: 0 }}>
              <div className="mono" style={{ wordBreak: 'break-all' }}>{terminLink()}</div>
              <div className="actions" style={{ marginTop: 10 }}>
                <a className="btn small" href="#/termin" target="_blank" rel="noreferrer">Öffnen</a>
                <Btn className="small" onClick={() => navigator.clipboard?.writeText(terminLink())}>Link kopieren</Btn>
              </div>
              <p className="muted" style={{ fontSize: '.84rem' }}>Auf die Website, ins Google-Profil, in die WhatsApp-Signatur – oder den QR-Code an die Werkstatttür.</p>
            </div>
          </div>
        </Card>
      </div>
      <Suspense fallback={<div className="laden">Lädt …</div>}><GoogleEinrichten /></Suspense>
      <Loading state={daten} />
      {daten.data && <>
        <Card title="Buchbare Leistungen" actions={<Btn disabled={busy} className="small" onClick={() => zeileSpeichern('termin_leistung', { name: `Neue Leistung ${daten.data.leistungen.length + 1}`, dauer_min: 60, platz_art: 'buehne', sort: daten.data.leistungen.length + 1, aktiv: false }, ['name', 'dauer_min', 'platz_art', 'sort', 'aktiv'])}>+ Leistung</Btn>}>
          <Table rows={daten.data.leistungen} cols={[
            { key: 'name', label: 'Leistung', render: (l) => <Selbst key={l.id} wert={l.name} speichern={(t) => (t.trim() ? zeileSpeichern('termin_leistung', { ...l, name: t }, ['name']) : false)} aria-label="Name" /> },
            { key: 'dauer_min', label: 'Dauer', render: (l) => <select value={l.dauer_min} onChange={(e) => zeileSpeichern('termin_leistung', { ...l, dauer_min: Number(e.target.value) }, ['dauer_min'])}>{[15, 30, 45, 60, 90, 120, 150, 180, 240].map((m) => <option key={m} value={m}>{m} Min.</option>)}</select> },
            { key: 'preis_text', label: 'Preis inkl. MwSt. (Anzeige)', render: (l) => <Selbst key={`p${l.id}`} wert={l.preis_text || ''} placeholder="ab 25 €" speichern={(t) => zeileSpeichern('termin_leistung', { ...l, preis_text: t || null }, ['preis_text'])} aria-label="Preis" /> },
            { key: 'platz_art', label: 'Platz', render: (l) => <select value={l.platz_art} onChange={(e) => zeileSpeichern('termin_leistung', { ...l, platz_art: e.target.value }, ['platz_art'])}><option value="buehne">Bühne</option><option value="reifenplatz">Reifenplatz</option><option value="egal">egal</option></select> },
            { key: 'aktiv', label: 'Online', render: (l) => <label className="kaestchen"><input type="checkbox" checked={l.aktiv} onChange={(e) => zeileSpeichern('termin_leistung', { ...l, aktiv: e.target.checked }, ['aktiv'])} aria-label="aktiv" /></label> },
          ]} />
        </Card>
        <div className="grid2">
          <Suspense fallback={<div className="laden">Lädt …</div>}><Plaetze onChange={daten.reload} /></Suspense>
          <Card title="Betriebsruhe" actions={<Btn disabled={busy} className="small" onClick={ruheNeu}>+ Zeitraum</Btn>}>
            <Table rows={daten.data.ruhe} empty="Nichts eingetragen" cols={[
              { key: 'von', label: 'Von', render: (r) => datum(r.von) }, { key: 'bis', label: 'Bis', render: (r) => datum(r.bis) }, { key: 'grund', label: 'Grund' },
              { key: 'x', label: '', align: 'r', render: (r) => <button className="link" onClick={() => run(async () => { await q(supabase.from('betriebsruhe').delete().eq('id', r.id)); daten.reload() })}>löschen</button> },
            ]} />
          </Card>
        </div>
      </>}
    </>
  )
}
