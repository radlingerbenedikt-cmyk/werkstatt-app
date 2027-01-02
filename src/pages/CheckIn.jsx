import { rechnungAusAuftrag } from '../lib/abrechnen'
import { darf } from '../lib/rechte'
import { zahlLesen, zahlOder } from '../lib/zahl'
import { emailFehler, kennzeichenFehler, kmFehler, plzFehler, pruefen, telefonFehler, zwischen } from '../lib/gueltig'
import PaketKacheln from '../PaketKacheln'
import { ZeitpunktEin } from '../ZeitEin'
import Icon from '../Icon'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase, q, rpc } from '../supabase'
import { useFirma } from '../App'
import { Kennzeichen, Badge, Btn, Field, useAction, useDialog, useLoad, useToast } from '../ui'
import { ausLokal, datum, datumZeit, download, eur, isoDatum, num, zeitText } from '../lib/format'
import { pruefeSchein, scheinTreffer } from '../lib/fahrzeugschein'
import { scheinDaten } from '../lib/scheinfelder'
import Gewaehlt from '../Gewaehlt'
import { ScheinMaske } from '../ScheinMaske'
import { fahrzeugFinden } from '../lib/fahrzeugtreffer'
import { kiLesen } from '../lib/bild'
import { laender } from '../lib/land'
import { FachHinweis } from '../Schluessel'
import DoppelKunde, { aehnlicheKunden } from '../DoppelKunde'
import { TANK, zustandErfasst } from '../lib/annahme-werte'
import { fahrzeugBereich } from '../lib/etiketten'
import { fahrzeugZuCode } from '../lib/fahrzeugcode'
import Scanner from '../Scanner'
import { KONTAKT, kontaktListe, kontaktWechseln } from '../lib/kontakt'
import { versuche, mitCache, istOfflineFehler } from '../lib/offline'
import '../lib/offline-jobs'
import { entwuerfe, entwurfLoeschen, entwurfSpeichern } from '../lib/entwurf'
import { Chips, Diktat, FotoKnopf, FreigabeSenden, NachrichtModal, Skizze, Unterschrift, WARNLEUCHTEN, WARN_ICONS, anredeKurz, freigabeLink } from '../Annahme'
import { AngebotsListe, DurchsichtFelder, PiktoWahl, befundFotos, ladePreise, satzVon } from '../Durchsicht'
import { ANGEBOTE, EXTRAS, anlaesse, angeboteFertig, angebotsliste, befundText, bruttoAus, nachStufe, nettoAus } from '../lib/durchsicht'
import { signatur } from '../MailVersand'
import PdfViewer from '../PdfViewer'
import { kern, passt } from '../lib/suchtext'
import { datumPflicht, finHinweis, finPruefziffer, huVorbei, monatText } from '../lib/eingabe'
import DatumEin from '../DatumEin'
import { nurAktive, sucheKunden } from '../lib/daten'
import { WIDERSPRUCH_HINWEIS } from '../lib/werbung'

const SEITEN = [['vorne', 'Vorne'], ['links', 'Links'], ['hinten', 'Hinten'], ['rechts', 'Rechts']]
const SCHRITTE = ['Fahrzeug', 'Zustand', 'Prüfen', 'Auftrag', 'Abschluss']
const KUNDENFELD = ['vorname', 'nachname', 'firmenname', 'mobil', 'email', 'strasse', 'plz', 'ort', 'land']
const KURZ = 'werkstatt-checkin-kurz'
const kurzGemerkt = () => { try { return localStorage.getItem(KURZ) === '1' } catch { return false } }
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s) }

/** Feld an seiner Beschriftung finden, in die Mitte holen und hineinspringen */
function zumFeld(name) {
  const gesucht = name.toLowerCase(), felder = [...document.querySelectorAll('.halle :is(input, textarea, select)')].filter((x) => x.getClientRects().length)
    .map((x) => [x, (x.getAttribute('aria-label') || x.closest('label')?.querySelector('span')?.textContent || x.closest('label')?.textContent || '').trim().toLowerCase()])
  const feld = (felder.find(([, t]) => t === gesucht) || felder.find(([, t]) => t.startsWith(gesucht)))?.[0]   // „Kennzeichen“ vor „Kennzeichen oder Name“
  feld?.focus({ preventScroll: true }); feld?.scrollIntoView({ block: 'center' })
}

export default function CheckIn() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { firma } = useFirma()
  const [run, busy] = useAction()
  const [schritt, setSchritt] = useState(0)
  const [kurz, setKurz] = useState(kurzGemerkt)   // kurzer Weg: ohne Zustand und Durchsicht
  const weg = kurz ? [0, 3, 4] : [0, 1, 2, 3, 4]
  const [schein, setSchein] = useState(null)
  const [scheinGross, setScheinGross] = useState(false)
  const [scheinMehr, setScheinMehr] = useState(null)   // gelesene Zusatzangaben für ein Bestandsauto: { id, daten }
  const [anfragen, setAnfragen] = useState(false)
  const [suche, setSuche] = useState('')
  const [scan, setScan] = useState(false)
  const [fz, setFz] = useState(null)              // gewähltes Fahrzeug inkl. kunde
  const [neu, setNeu] = useState(null)            // Formular für Neukunde
  const [sucht, setSucht] = useState(false)   // solange die Suche läuft, ist „Weiter“ gesperrt: Ein zweiter Tipp ginge sonst verloren
  const [doppelt, setDoppelt] = useState(null), trotzdem = useRef('')   // Kunde ähnlich vorhanden: { treffer, wer }
  const [termin, setTermin] = useState(null)      // vorhandener Auftrag (Termin), der eingecheckt wird
  const [z, setZ] = useState({ km: '', tank: null, warn: [], fotos: {}, tacho: null, schaeden: [], fach: '', felgenschloss: null, serviceheft: null, wertsachen: '' })
  const [auf, setAuf] = useState({ wunsch: '', grenze: '', abholung: '', kontakt: 'telefon', pakete: [] })
  const [sig, setSig] = useState(null)
  const [sigName, setSigName] = useState('')
  const [ok, setOk] = useState(false)
  const [fertig, setFertig] = useState(null)      // { auftrag, K, FZ, fotos }
  const [pdf, setPdf] = useState(null)
  const [mail, setMail] = useState(false)
  const [pakete, setPakete] = useState([])
  const [leuchten, setLeuchten] = useState(false)
  const [punkte, setPunkte] = useState({})        // Durchsicht: { wischer_vorn: { s: 'bald', notiz, foto } }
  const [bilder, setBilder] = useState({})
  const [extras, setExtras] = useState([])
  const [antworten, setAntworten] = useState({})
  const [preise, setPreise] = useState({})

  // Feste IDs je Check-in: Nach einem Fehler erneut „Annehmen“ ergänzt denselben Auftrag statt einen zweiten anzulegen
  const ids = useRef(null)
  ids.current ||= { kunde: crypto.randomUUID(), fahrzeug: crypto.randomUUID(), auftrag: crypto.randomUUID() }
  const fotoIds = useRef(new Map())
  const fotoId = (art, bild) => { const k = art + bild; if (!fotoIds.current.has(k)) fotoIds.current.set(k, crypto.randomUUID()); return fotoIds.current.get(k) }

  // Entwurf auf dem Gerät: überlebt Neuladen und abgeräumte Seiten
  const [angefangen, setAngefangen] = useState([])
  useEffect(() => {
    const t = params.get('auftrag')
    entwuerfe().then((l) => setAngefangen(t ? l.filter((e) => e.daten.termin?.id === t) : l)).catch(() => {})
  }, [])
  useEffect(() => {
    if (fertig || !(fz || neu) || (!schritt && !neu)) return
    const t = setTimeout(() => entwurfSpeichern(ids.current.auftrag, { ids: ids.current, schritt, kurz, fz, neu, termin, z, auf, sigName, punkte, bilder, extras, antworten, scheinMehr }).catch(() => {}), 600)
    return () => clearTimeout(t)
  }, [schritt, kurz, fz, neu, termin, z, auf, sigName, punkte, bilder, extras, antworten, scheinMehr, fertig])
  const weitermachen = ({ daten: d }) => run(async () => {
    // Bis zu 24 Stunden alt: Fahrzeug oder Halter können sich inzwischen geändert haben
    let neuerHalter = null
    if (d.fz?.id) {
      try {
        const jetzt = await q(supabase.from('fahrzeug').select('*, kunde(*)').eq('id', d.fz.id).maybeSingle())
        if (!jetzt?.kunde) throw new Error('Dieses Fahrzeug wurde inzwischen gelöscht. Bitte den angefangenen Check-in verwerfen und neu beginnen.')
        if (jetzt.kunde_id !== (d.fz.kunde_id || d.fz.kunde?.id)) neuerHalter = jetzt
      } catch (e) { if (!istOfflineFehler(e)) throw e }
    }
    if (neuerHalter) await waehlen(neuerHalter.id)   // Hinweise, offene Rechnungen und Name gehören zum neuen Halter
    ids.current = d.ids
    if (!neuerHalter) { setFz(d.fz); setSigName(d.sigName) }
    setNeu(d.neu); setTermin(d.termin); setZ(d.z); setAuf(d.auf)
    setPunkte(d.punkte); setBilder(d.bilder); setExtras(d.extras); setAntworten(d.antworten); setScheinMehr(d.scheinMehr || null)
    setKurz(!!d.kurz); setSchritt(Math.min(d.schritt, SCHRITTE.length - 1)); setAngefangen([])
    if (neuerHalter) throw new Error(`Der Halter hat inzwischen gewechselt: jetzt ${neuerHalter.kunde.anzeigename}. Bitte Angaben und Zusagen prüfen.`)
  })

  const alle = useLoad(async () => {
    const basis = await mitCache('checkin-basis', async () => {
      const [liste, pakete, preise] = await Promise.all([
        q(supabase.from('fahrzeug').select('id, kunde_id, kennzeichen, fin, marke, modell, km_stand, kunde(id, anzeigename, vorname, nachname, anrede, firmenname, email, mobil, telefon, aktiv, erinnerung_ok)').eq('aktiv', true).limit(20000)).then((l) => l.filter((f) => f.kunde?.aktiv !== false)),
        q(supabase.from('paket').select('*').eq('aktiv', true).order('sort').order('name')).catch(() => []),
        ladePreise().catch(() => ({})),
      ])
      return { liste, pakete, preise }
    })
    const liste = basis.liste
    setPakete(basis.pakete)
    setPreise(basis.preise || {})
    const id = params.get('auftrag')
    if (id) {
      const a = await q(supabase.from('auftrag').select('*, kunde(*), fahrzeug(*)').eq('id', id).single())
      setTermin(a)
      if (a.fahrzeug) await waehlen(a.fahrzeug.id)
      setAuf((x) => ({ ...x, wunsch: a.kundenwunsch || '' }))
    } else if (params.get('fahrzeug')) await waehlen(params.get('fahrzeug'))
    return liste
  }, [])

  const treffer = useMemo(() => {
    if (kern(suche).length < 2) return []
    return (alle.data || []).filter((f) => passt(suche, [f.kennzeichen, f.fin, f.marke, f.modell, f.kunde?.anzeigename, f.kunde?.mobil, f.kunde?.telefon])).slice(0, 8)
  }, [suche, alle.data])
  // Kunden ohne (aktives) Auto stehen nicht in der Fahrzeugliste, sollen aber auch gefunden werden
  const [ohneAuto, setOhneAuto] = useState([])
  useEffect(() => {
    if (fz || neu || kern(suche).length < 2 || !alle.data) { setOhneAuto([]); return }
    let gilt = true
    const t = setTimeout(() => sucheKunden(suche).then((l) => gilt && setOhneAuto(l.filter((k) => !alle.data.some((f) => f.kunde_id === k.id)).slice(0, 5))).catch(() => gilt && setOhneAuto([])), 250)
    return () => { gilt = false; clearTimeout(t) }
  }, [suche, alle.data, fz, neu])

  /** Fahrzeug wählen und Hinweise laden. Wurde inzwischen weitergetippt, gilt die alte Wahl nicht mehr */
  const wahl = useRef(0)
  const waehlen = async (id) => {
    const nr = ++wahl.current
    let f
    try { f = await q(supabase.from('fahrzeug').select('*, kunde(*)').eq('id', id).single()) } catch (e) {
      if (!istOfflineFehler(e)) throw e
      if (nr !== wahl.current) return
      f = (alle.data || []).find((x) => x.id === id)     // offline: Daten aus dem Zwischenspeicher, ohne Hinweise
      setFz({ ...f, hinweise: { reifen: [], op: [], offen: [], reifenAlt: [], offline: true } })
      setNeu(null)
      setSigName([f.kunde?.vorname, f.kunde?.nachname].filter(Boolean).join(' ') || f.kunde?.anzeigename || '')
      return
    }
    const [reifen, rechnungen, offen, reifenAlt, auftraege, checks, wartung] = await Promise.all([
      q(supabase.from('reifeneinlagerung').select('einlagerungsnr, lagerplatz, saison, dimension').eq('kunde_id', f.kunde_id).eq('status', 'eingelagert')),
      q(supabase.from('rechnung').select('id').eq('kunde_id', f.kunde_id).eq('status', 'festgeschrieben')),
      q(supabase.from('auftrag').select('id, auftragsnr, status, termin, unterschrieben_am, kundenwunsch').eq('fahrzeug_id', f.id).in('status', ['angenommen', 'in_arbeit', 'fertig'])),
      q(supabase.from('v_reifen_angebot').select('einlagerungsnr, grund, kunde_id, fahrzeug_id').eq('kunde_id', f.kunde_id)).then(nurAktive).catch(() => []),
      q(supabase.from('auftrag').select('annahme_am, status, auftragsposition(bezeichnung)').eq('fahrzeug_id', f.id).order('annahme_am', { ascending: false }).limit(50)).catch(() => null),
      q(supabase.from('fahrzeugcheck').select('erstellt_am, angebote').eq('fahrzeug_id', f.id).order('erstellt_am', { ascending: false }).limit(1)).catch(() => []),
      q(supabase.from('wartungsintervall').select('arbeit, faellig_am, erstellt_am').eq('fahrzeug_id', f.id)).catch(() => []),
    ])
    const op = rechnungen.length ? await q(supabase.from('v_offene_posten').select('rechnungsnr, offen, tage_ueberfaellig').in('id', rechnungen.map((r) => r.id))) : []
    if (nr !== wahl.current) return
    setFz({ ...f, hinweise: { reifen, op, offen, reifenAlt, anlaesse: auftraege ? anlaesse({ fz: f, reifen, auftraege, letzte: checks[0], wartung }) : [] } })
    setPunkte({}); setBilder({}); setExtras([]); setAntworten({})
    setNeu(null)
    setSigName([f.kunde.vorname, f.kunde.nachname].filter(Boolean).join(' ') || f.kunde.anzeigename)
  }

  /** QR-Aufkleber im Auto: Kamera, oder Handscanner tippt ins Suchfeld */
  const gescannt = (code) => run(async () => {
    const f = await fahrzeugZuCode(supabase, q, code)
    if (!f) throw new Error('Das ist kein QR-Aufkleber aus einem Auto.')
    if (f.aktiv === false) throw new Error('Dieses Auto ist stillgelegt. Bitte über das Kennzeichen suchen oder neu aufnehmen.')
    setSuche(f.kennzeichen || ''); await waehlen(f.id)
  })
  const suchen = (t) => {
    wahl.current++
    if (fz && !termin) setFz(null)   // neu tippen heißt: ein anderes Auto
    if (!fahrzeugBereich(t.trim().replace(/ß/g, '-'))) return setSuche(t)
    setSuche(''); gescannt(t)
  }

  const kennzeichenFoto = (bild) => run(async () => {
    const r = await kiLesen('kennzeichen', bild)
    if (!r.kennzeichen) throw new Error('Kennzeichen nicht lesbar – bitte eintippen')
    setSuche(r.kennzeichen)
    const { treffer: gleiche, eindeutig } = fahrzeugFinden(alle.data, { kennzeichen: r.kennzeichen })
    if (eindeutig) await waehlen(eindeutig.id)
    else if (!gleiche.length) setNeu((n) => ({ ...(n || {}), kennzeichen: r.kennzeichen }))
  })

  const scheinFoto = (bild) => run(async () => {
    const { scheinLesen } = await import('../lib/schein-foto')   // liest auf dem Gerät, ohne KI-Dienst
    const { roh, unsicher } = await scheinLesen(bild)
    setSchein({ ...pruefeSchein(roh, alle.data || [], unsicher), bild })
  }, 'Fahrzeugschein ausgelesen – bitte prüfen')

  const tachoFoto = (bild) => {
    setZ((x) => ({ ...x, tacho: bild }))
    run(async () => {
      const r = await kiLesen('tacho', bild)
      setZ((x) => ({ ...x, km: r.km ? String(r.km) : x.km, tank: r.tank_achtel ?? x.tank, warn: r.warnleuchten?.length ? r.warnleuchten : x.warn }))
    }).catch(() => {})
  }

  const kmAlt = fz?.km_stand
  const kmFalsch = kmFehler(z.km), kmZahl = z.km && !kmFalsch ? Number(String(z.km).replace(/\D/g, '')) : null
  const kmWarnung = kmZahl != null && kmAlt && kmZahl < kmAlt
  const name = neu ? (neu.firmenname || [neu.vorname, neu.nachname].filter(Boolean).join(' ')) : fz?.kunde?.anzeigename

  // Auto ist schon bekannt, der Kunde aber neu: Halterwechsel
  const bekannt = useMemo(() => (neu ? fahrzeugFinden(alle.data, neu) : { treffer: [], perFin: [] }), [neu, alle.data])
  const vorher = (neu?.vorher || []).filter((id) => bekannt.treffer.some((f) => f.id === id))

  const satz = satzVon(firma)
  const vorschlaege = fz?.hinweise?.anlaesse || []
  const angebote = angebotsliste(punkte, extras)
  const befunde = [...nachStufe(punkte, 'jetzt'), ...nachStufe(punkte, 'bald')]
  // Mehraufwand und Kleinigkeiten fallen erst bei der Arbeit an, die bucht die Werkstatt über „Scannen“
  const annahmePakete = pakete.filter((p) => (p.gruppe || 'arbeit') === 'arbeit' || auf.pakete.includes(p.id))
  const erfasst = zustandErfasst({ tank: z.tank, warnleuchten: z.warn, felgenschloss: z.felgenschloss, serviceheft: z.serviceheft, wertsachen: z.wertsachen }) || z.schaeden.length > 0 || Object.keys(z.fotos).length > 0
  const zugesagt = angebote.filter((a) => antworten[a.key]?.antwort === 'ja')

  /** Auf der Seite mit dem km-Feld: Unlesbares hält auf, Leeres oder weniger als beim letzten Mal wird einmal bestätigt */
  const kmBestaetigt = useRef(null), dialog = useDialog(), toast = useToast()
  const kmHaelt = async () => {
    if (schritt !== (kurz ? 3 : 1)) return false
    if (kmFalsch) { run(async () => { throw new Error(`km-Stand: ${kmFalsch}.`) }); return true }
    if (kmBestaetigt.current === z.km || (kmZahl != null && !kmWarnung)) return false
    const gut = await dialog.confirm(kmZahl == null ? 'Es ist kein km-Stand eingetragen. Auf dem Protokoll steht dann keiner.' : `Der km-Stand ist mit ${num(kmZahl)} km niedriger als beim letzten Besuch (${num(kmAlt)} km).`, { title: 'km-Stand prüfen', ok: kmZahl == null ? 'Ohne km-Stand weiter' : 'Ja, stimmt so', abbruch: 'Eintragen' })
    if (gut) kmBestaetigt.current = z.km
    return !gut
  }
  // Meldung zeigen und gleich in das Feld springen, um das es geht. Der Name steht am Anfang der Meldung oder wird genannt
  const fehlt = (e, feld) => { zumFeld(feld || /(Kennzeichen|FIN)/.exec(e.message)?.[1] || e.message.split(':')[0]); return run(async () => { throw e }) }
  const weiter = async () => { setSucht(true); try { return await weiterGehen() } finally { setSucht(false) } }
  const weiterGehen = async () => {
    if (schritt === 0) {
      if (schein) return run(async () => { throw new Error('Fahrzeugschein zuerst prüfen oder verwerfen') })
      // Kennzeichen ganz getippt, Vorschlag nicht angetippt: Es ist trotzdem eindeutig dieses Auto
      const genau = !fz && !neu && fahrzeugFinden(alle.data, { kennzeichen: suche }).eindeutig
      if (genau) return run(async () => { await waehlen(genau.id) })
      if (!fz && !neu) return run(async () => { throw new Error('Fahrzeug suchen oder neuen Kunden anlegen') })
      if (neu && !neu.nachname?.trim() && !neu.firmenname?.trim()) return fehlt(new Error('Name des Kunden fehlt'), 'Nachname')
      if (neu) {
        try {
          if (!neu.kennzeichen?.trim() && !neu.fin?.trim()) throw new Error('Bitte das Kennzeichen eintragen. Hat das Auto noch keins, dann die FIN.')
          pruefen([['Kennzeichen', neu.kennzeichen, kennzeichenFehler], ...(neu.kunde ? [] : [['Handy', neu.mobil, telefonFehler], ['E-Mail', neu.email, emailFehler], ['PLZ', neu.plz, (v) => plzFehler(v, neu.land)]])])
           datumPflicht(neu.erstzulassung, 'Erstzulassung'); datumPflicht(neu.naechste_hu, 'Nächste HU'); if (neu.fin && !finPruefziffer(neu.fin)) throw new Error(`FIN prüfen: ${finHinweis(neu.fin)}. Oder das Feld leeren.`) } catch (e) { return fehlt(e) }
      }
      if (bekannt.perFin.some((f) => !vorher.includes(f.id))) return run(async () => { throw new Error('Dieses Auto ist schon hinterlegt. Bitte den Kunden wählen oder „Neuer Halter“ ankreuzen.') })
      const wer = neu && !neu.kunde && JSON.stringify([neu.vorname, neu.nachname, neu.firmenname, neu.mobil, neu.email])
      if (wer && trotzdem.current !== wer) {
        let treffer = []
        try { treffer = await aehnlicheKunden(neu) } catch (e) { if (!istOfflineFehler(e)) return run(async () => { throw e }) }   // ohne Netz nicht aufhalten
        if (treffer.length) { setDoppelt({ treffer, wer }); return false }
      }
      if (neu && !sigName) setSigName(name)
    }
    if (schritt === 3) {
      try { pruefen([['Kostengrenze', auf.grenze, zwischen(0, 1000000)]]) } catch (e) { return fehlt(e) }
      if (!auf.wunsch.trim()) return fehlt(new Error('Was soll gemacht werden?'), 'Kundenwunsch')
      try { angeboteFertig(angebote, antworten, satz) } catch (e) { return run(async () => { throw e }) }
    }
    if (await kmHaelt()) return false
    setSchritt(weg[weg.indexOf(schritt) + 1])
    window.scrollTo(0, 0)
  }

  const abschliessen = () => run(async () => {
    if (!sig) throw new Error('Bitte unterschreiben lassen')
    if (!sigName.trim()) throw new Error('Name des Unterschreibenden fehlt')
    if (!ok) throw new Error('Bitte die Bestätigung ankreuzen')
    const fotos = [
      ...SEITEN.filter(([k]) => z.fotos[k]).map(([k, l]) => ({ id: fotoId(k, z.fotos[k]), art: 'annahme', bild: z.fotos[k], notiz: l })),
      ...(z.tacho ? [{ id: fotoId('tacho', z.tacho), art: 'tacho', bild: z.tacho, notiz: kmZahl ? `${num(kmZahl)} km` : null }] : []),
      ...z.schaeden.filter((x) => x.bild).map((x, i) => ({ id: fotoId('schaden' + i, x.bild), art: 'schaden', bild: x.bild, x: x.x, y: x.y, notiz: x.notiz || null })),
      ...befundFotos(punkte, bilder, 'annahme'),
    ]
    const ohne = z.schaeden.map((x, i) => (x.bild ? null : `${i + 1}. ${x.notiz || 'markiert'}`)).filter(Boolean)
    const durchsicht = { punkte, angebote: angeboteFertig(angebote, antworten, satz) }
    const payload = {
      ids: ids.current, schein: fz && scheinMehr?.id === fz.id ? scheinMehr : null,
      neu: neu && { ...neu, vorher }, kunde: fz?.kunde && { id: fz.kunde.id || fz.kunde_id, ...fz.kunde }, fahrzeug: fz && { id: fz.id, km_stand: fz.km_stand, kennzeichen: fz.kennzeichen, marke: fz.marke, modell: fz.modell, fin: fz.fin }, terminId: termin?.id || null,
      felder: {
        km_stand: kmZahl, kundenwunsch: auf.wunsch.trim(), tank: z.tank, warnleuchten: z.warn, schluessel_fach: z.fach || null,
        felgenschloss: z.felgenschloss, serviceheft: z.serviceheft, wertsachen: z.wertsachen || null,
        kostengrenze: zahlLesen(auf.grenze),
        abholung: auf.abholung ? ausLokal(auf.abholung) : null, kontakt_weg: auf.kontakt || 'telefon',
      },
      fotos, ohneBildText: ohne.length ? 'Vorschäden ohne Foto: ' + ohne.join('; ') : null,
      durchsicht: Object.keys(punkte).length || angebote.length ? durchsicht : null,
      pakete: auf.pakete, sig, sigName: sigName.trim(), kmZahl, zeit: new Date().toISOString(),
    }
    const r = await versuche('checkin', payload, `Check-in ${fz?.kennzeichen || neu?.kennzeichen || ''}`)
    entwurfLoeschen(ids.current.auftrag).catch(() => {})
    const pdfFotos = [...fotos, ...ohne.map((t) => ({ art: 'schaden', notiz: t.replace(/^\d+\. /, '') }))]
    if (r.offline) setFertig({ offline: true, K: fz?.kunde || { anzeigename: name }, FZ: fz || { kennzeichen: neu?.kennzeichen }, fotos: pdfFotos })
    else setFertig({ ...r.wert, fotos: pdfFotos, check: payload.durchsicht, gleich: auf.pakete.length > 0 || zugesagt.length > 0 })
    window.scrollTo(0, 0)
  })

  const pdfBytes = async () => (await import('../lib/annahme-pdf')).annahmePdf({ F: firma, a: fertig.auftrag, K: fertig.K, FZ: fertig.FZ, fotos: fertig.fotos, check: fertig.check, satz })

  /* ---------- Abschluss ---------- */
  if (fertig?.offline) {
    return (
      <div className="halle">
        <div className="halle-kopf"><button className="start-knopf klein" onClick={() => nav('/halle')}>⌂ Halle</button><h1>Check-in gespeichert</h1><span /></div>
        <div className="halle-karte erfolg">
          <div style={{ fontSize: '2.4rem' }}>📶</div>
          <h2 style={{ margin: '4px 0' }}>{fertig.FZ?.kennzeichen} angenommen – offline</h2>
          <div className="muted">Kein Netz: Check-in, Fotos und Unterschrift sind auf dem Handy gespeichert und werden automatisch übertragen, sobald wieder Verbindung da ist. Das Protokoll kannst du danach im Auftrag mailen.</div>
        </div>
        <div className="halle-knoepfe"><Btn className="gross primary" onClick={() => nav('/checkin')}><Icon name="pkw" /> Nächster Check-in</Btn><Btn className="gross" onClick={() => nav('/halle')}>Zur Halle</Btn></div>
      </div>
    )
  }
  if (fertig) {
    const { auftrag: a, K, FZ, freigaben = [], gleich } = fertig
    const empfehlungen = freigaben.length ? `\nUnsere Empfehlungen, in Ruhe zum Entscheiden:\n${freigaben.map((f) => `• ${f.text}: ${eur(bruttoAus(f.betrag_netto, f.ust_satz))}\n  ${freigabeLink(f.token)}`).join('\n')}\n` : ''
    return (
      <div className="halle">
        <div className="halle-kopf"><button className="start-knopf klein" onClick={() => nav('/halle')}>⌂ Halle</button><h1>Check-in fertig</h1><span /></div>
        <div className="halle-karte erfolg">
          <div style={{ fontSize: '2.4rem' }}>✔</div>
          <h2 style={{ margin: '4px 0' }}>{FZ.kennzeichen} angenommen</h2>
          <div className="muted">Auftrag {a.auftragsnr} · {K.anzeigename}{a.schluessel_fach ? ` · Schlüssel Fach ${a.schluessel_fach}` : ''}</div>
          {freigaben.length > 0 && <div style={{ marginTop: 8 }}><b>{freigaben.length === 1 ? 'Eine Empfehlung wartet' : `${freigaben.length} Empfehlungen warten`} noch auf Antwort.</b> Die Links stehen auch in der E-Mail mit dem Protokoll.</div>}
          {freigaben.length > 0 && <Btn className="gross voll" variant="primary" onClick={() => setAnfragen(true)}>{freigaben.length === 1 ? 'Anfrage jetzt senden' : `Alle ${freigaben.length} Anfragen senden`}</Btn>}
        </div>
        <div className="halle-knoepfe">
          <Btn className="gross primary" onClick={() => nav(`/auftraege/${a.id}`)}><Icon name="auftrag" /> Zum Auftrag</Btn>
          {gleich && darf('rechnungen') && <Btn className="gross" disabled={busy} onClick={() => run(async () => { const r = await rechnungAusAuftrag(a.id, dialog, toast.err); if (!r) return false; nav(`/rechnungen/${r}`) })}><Icon name="rechnung" /> Schon erledigt: gleich abrechnen</Btn>}
          <Btn className="gross" onClick={() => run(async () => setPdf(await pdfBytes()))}><Icon name="rechnung" /> Annahmeprotokoll ansehen</Btn>
          <Btn className="gross" onClick={() => setMail(true)}><Icon name="mail" /> Protokoll an Kunden mailen</Btn>
          <Btn className="gross" onClick={() => nav('/checkin')}><Icon name="pkw" /> Nächster Check-in</Btn>
        </div>
        {pdf && <PdfViewer bytes={pdf} titel={`Annahme ${a.auftragsnr}`} onClose={() => setPdf(null)} onSave={() => download(pdf, `Annahme_${a.auftragsnr}.pdf`, 'application/pdf')} />}
        {anfragen && <FreigabeSenden auftrag={{ ...a, kunde: K, fahrzeug: FZ }} liste={freigaben} onClose={() => setAnfragen(false)} />}
        {mail && <NachrichtModal titel="Annahmeprotokoll senden" kunde={K} art="annahme" auftragId={a.id} an={K.email || neu?.email || ''} onClose={() => setMail(false)}
          betreff={`Auftragsbestätigung ${a.auftragsnr} – ${FZ.kennzeichen || ''}`}
          text={`${anredeKurz(K)}\n\nvielen Dank für Ihren Auftrag. Anbei die Auftragsbestätigung mit dem Zustand Ihres Fahrzeugs bei der Annahme.\n\nAuftrag: ${a.kundenwunsch}\n${a.abholung ? `Voraussichtlich fertig: ${zeitText(a.abholung, { dateStyle: 'medium', timeStyle: 'short' })}\n` : ''}${empfehlungen}\nWir melden uns, sobald Ihr Fahrzeug abholbereit ist.\n\n${signatur(firma)}`}
          anhaenge={async () => [{ dateiname: `Annahme_${a.auftragsnr}.pdf`, base64: b64(await pdfBytes()), typ: 'application/pdf' }]} />}
      </div>
    )
  }

  const H = fz?.hinweise
  const extra = (w) => setExtras((x) => (x.includes(w) ? x.filter((y) => y !== w) : [...x, w]))
  const kmFeld = <>
    <Field label="km-Stand" hint={kmAlt ? `zuletzt ${num(kmAlt)} km` : ''}>
      <input className="gross" inputMode="numeric" value={z.km} aria-invalid={kmFalsch ? true : undefined} onChange={(e) => setZ({ ...z, km: e.target.value })} />
    </Field>
    {kmFalsch && <small className="fehler-text" role="alert">{kmFalsch}</small>}
    {kmWarnung && <div className="hw rot">⚠ km-Stand ist niedriger als beim letzten Besuch ({num(kmAlt)} km) – Tacho prüfen!</div>}
  </>
  const fachFeld = <Field label="Schlüsselfach"><input className="gross" value={z.fach} onChange={(e) => setZ({ ...z, fach: e.target.value })} placeholder="z. B. 12" /></Field>, fachHinweis = <FachHinweis fach={z.fach} auftragId={termin?.id} onWahl={(n) => setZ((x) => ({ ...x, fach: n }))} />
  const ansprechen = vorschlaege.length > 0 && <div className="halle-karte"><h3>Für dieses Auto ansprechen</h3>
    <PiktoWahl werte={vorschlaege.map((v) => [v.key, ANGEBOTE[v.key].name, ANGEBOTE[v.key].icon, v.grund])} aktiv={(w) => extras.includes(w)} onToggle={extra} /></div>
  const huBald = fz?.naechste_hu && new Date(fz.naechste_hu) < new Date(Date.now() + 60 * 86400000)

  return (
    <div className="halle">
      <div className="halle-kopf">
        <button className="link" onClick={() => (schritt ? setSchritt(weg[weg.indexOf(schritt) - 1]) : nav('/halle'))}>← {schritt ? 'Zurück' : 'Halle'}</button>
        <h1>Check-in{termin ? ` ${termin.auftragsnr}` : ''}</h1>
        <span className="muted">{weg.indexOf(schritt) + 1}/{weg.length}</span>
      </div>
      {schritt > 0 && <Gewaehlt kunde={neu || fz?.kunde} fahrzeug={neu || fz} />}
      <div className="schritte">{weg.map((i) => <span key={i} className={i === schritt ? 'an' : i < schritt ? 'fertig' : ''}>{SCHRITTE[i]}</span>)}</div>

      {scan && <Scanner titel="QR-Aufkleber scannen" hinweis="Aufkleber im Auto in den Rahmen halten" onCode={gescannt} onClose={() => setScan(false)} />}
      {schritt === 0 && (
        <>
          {alle.data && angefangen.map((e) => (
            <div key={e.id} className="halle-karte">
              <b>Angefangener Check-in: {e.daten.fz?.kennzeichen || e.daten.neu?.kennzeichen || 'neues Fahrzeug'}</b>
              <div className="muted">{datumZeit(new Date(e.zeit).toISOString())}, bei „{SCHRITTE[e.daten.schritt]}“</div>
              <div className="halle-knoepfe zwei">
                <Btn className="gross primary" disabled={busy} onClick={() => weitermachen(e)}>Weitermachen</Btn>
                <Btn className="gross" onClick={() => run(async () => { await entwurfLoeschen(e.id); setAngefangen((x) => x.filter((y) => y.id !== e.id)) }, 'Verworfen')}>Verwerfen</Btn>
              </div>
            </div>
          ))}
          <div className="halle-karte">
            <Chips werte={[[true, 'Kurz'], [false, 'Ausführlich']]} aktiv={(w) => kurz === w} onToggle={(w) => { setKurz(w); try { localStorage.setItem(KURZ, w ? '1' : '0') } catch { /* Speicher gesperrt */ } }} />
            <p className="muted">{kurz ? 'Fahrzeug, Auftrag, Unterschrift. Ohne Fotos, Vorschäden und Durchsicht.' : 'Mit Zustand, Fotos, Vorschäden und Durchsicht.'}</p>
            <Field label="Kennzeichen oder Name">
              <input className="gross" value={suche} onChange={(e) => suchen(e.target.value)} placeholder="RO-AB 123" autoFocus={!termin} autoCapitalize="characters" />
            </Field>
            <div className="halle-knoepfe zwei">
              <FotoKnopf onFoto={kennzeichenFoto} className="gross"><Icon name="kamera" /> Kennzeichen</FotoKnopf>
              <FotoKnopf onFoto={scheinFoto} max={4000} qualitaet={0.9} className="gross"><Icon name="rechnung" /> Fahrzeugschein</FotoKnopf>
              {!termin && <Btn className="gross breit" onClick={() => setScan(true)}>QR-Aufkleber scannen</Btn>}
            </div>
            <p className="muted">Den Fahrzeugschein liest dieses Gerät selbst, das Foto wird nicht verschickt. Fotos von Kennzeichen und Tacho gehen zum Auslesen an einen externen KI-Dienst, wenn er eingerichtet ist. Eintippen geht immer.</p>
            {busy && <div className="laden">Lese Foto …</div>}
            {schein && <div className="halle-karte">
              <b>Erkannte Daten – vor Übernahme prüfen</b>
              {schein.warnungen.map(w => <div key={w} className="hw gelb">{w}</div>)}
              {schein.bild && <button type="button" className={`schein-foto ${scheinGross ? 'gross' : ''}`} onClick={() => setScheinGross(!scheinGross)} aria-label={scheinGross ? 'Foto verkleinern' : 'Foto vergrößern'}><img src={schein.bild} alt="Fahrzeugschein" /></button>}
              <p className="muted">Namen und Umlaute immer kurz gegenlesen.{schein.unsicher.length > 0 && ' Gelbe Felder waren schwer zu lesen.'}</p>
              <ScheinMaske werte={schein.felder} unsicher={schein.unsicher} setze={(k, v) => setSchein((s) => { const felder = { ...s.felder, [k]: v }; return { ...s, felder, unsicher: s.unsicher.filter((x) => x !== k), treffer: scheinTreffer(felder, alle.data || []) } })} />
              {schein.treffer.map(f => <Btn key={f.id} onClick={() => run(async () => { const daten = scheinDaten(schein.felder); await waehlen(f.id); setScheinMehr({ id: f.id, daten }); setSchein(null) })}>Bestandsfahrzeug: {[f.kennzeichen, f.fin, f.kunde?.anzeigename].filter(Boolean).join(' · ')}</Btn>)}
              {!termin && <Btn onClick={() => { setFz(null); setNeu({...schein.felder}); setSchein(null) }}>{schein.treffer.length ? 'Neuer Halter: als neuen Kunden aufnehmen' : 'Als neuen Entwurf übernehmen'}</Btn>}
              <Btn onClick={() => setSchein(null)}>Verwerfen</Btn>
            </div>}

            {!fz && !neu && kern(suche).length >= 2 && !treffer.length && (alle.error
              ? <div className="hw rot">Die Fahrzeugliste konnte nicht geladen werden. <button type="button" className="link" onClick={alle.reload}>Nochmal versuchen</button></div>
              : alle.data ? !ohneAuto.length && <p className="muted" role="status">Nichts gefunden zu „{suche}“. Anders schreiben oder unten neu anlegen.</p>
              : <p className="muted" role="status">Autos werden geladen …</p>)}
            {ohneAuto.length > 0 && !fz && !neu && <div className="trefferliste">{ohneAuto.map((k) => (
              <button key={k.id} onClick={() => nav(`/kunden/${k.id}`)}>
                <b>{k.anzeigename}</b> <span className="muted">noch ohne Auto, beim Kunden anlegen →</span></button>))}</div>}
            {treffer.length > 0 && !fz && (
              <div className="trefferliste">
                {treffer.map((f) => (
                  <button key={f.id} onClick={() => run(() => waehlen(f.id))}>
                    <Kennzeichen kz={f.kennzeichen} ersatz={f.fin} /> <span>{[f.marke, f.modell].filter(Boolean).join(' ')}</span>
                    <span className="muted">{f.kunde?.anzeigename}</span>
                  </button>
                ))}
              </div>
            )}
            {!fz && !neu && <Btn className="gross" onClick={() => setNeu({ kennzeichen: /\d/.test(suche) ? suche.toUpperCase() : '', nachname: /\d/.test(suche) ? '' : suche })}>+ Neuer Kunde mit Fahrzeug</Btn>}
          </div>

          {fz && (
            <div className="halle-karte">
              <div className="zeile-zwischen">
                <div>
                  <div className="kz">{fz.kennzeichen}</div>
                  <div>{[fz.marke, fz.modell].filter(Boolean).join(' ')}</div>
                  <div><b>{fz.kunde.anzeigename}</b> · {fz.kunde.mobil || fz.kunde.telefon || 'keine Telefonnr.'}</div>
                </div>
                {!termin && <button className="link" onClick={() => { setFz(null); setSuche('') }}>ändern</button>}
              </div>
              <div className="hinweise">
                {huBald && <div className="hw rot">HU {huVorbei(fz.naechste_hu) ? 'abgelaufen' : 'fällig'} {monatText(fz.naechste_hu)} – gleich anbieten</div>}
                {H.anlaesse?.filter((x) => x.key === 'bremsfluessigkeit' && /fällig/.test(x.grund)).map((x) => <div key={x.key} className="hw rot">{x.grund} – gleich anbieten</div>)}
                {H.reifen.map((r) => <div key={r.einlagerungsnr} className="hw blau">{r.saison === 'winter' ? 'Winter' : r.saison === 'sommer' ? 'Sommer' : ''}reifen eingelagert · Platz {r.lagerplatz}{r.dimension ? ` · ${r.dimension}` : ''}</div>)}
                {H.reifenAlt.map((r) => <div key={r.einlagerungsnr} className="hw rot"><Icon name="reifen" /> Eingelagerte Reifen: {r.grund} – neue Reifen anbieten</div>)}
                {H.op.length > 0 && <div className="hw gelb">Offene Rechnung: {eur(H.op.reduce((s, o) => s + Number(o.offen), 0))} ({H.op.map((o) => o.rechnungsnr).join(', ')})</div>}
                {!termin && H.offen.map((o) => (
                  <div key={o.id} className="hw gelb">Offener Auftrag {o.auftragsnr}{o.kundenwunsch ? `: ${o.kundenwunsch.slice(0, 40)}` : ''}
                    {!o.unterschrieben_am && <> · <button className="link" onClick={() => run(async () => { const a = await q(supabase.from('auftrag').select('*, kunde(*), fahrzeug(*)').eq('id', o.id).single()); setTermin(a); setAuf((x) => ({ ...x, wunsch: a.kundenwunsch || x.wunsch })) })}>diesen einchecken</button></>}
                  </div>
                ))}
                {H.offline && <div className="hw gelb"><Icon name="funk" /> Offline – Hinweise (HU, Reifen, offene Rechnungen) gerade nicht verfügbar</div>}
                {fz.km_stand && <div className="hw">Letzter km-Stand: {num(fz.km_stand)} km ({datum(fz.km_datum)})</div>}
              </div>
            </div>
          )}

          {neu && (
            <div className="halle-karte">
              <div className="zeile-zwischen"><b>{neu.kunde ? 'Neues Auto' : 'Neuer Kunde'}</b><button className="link" onClick={() => setNeu(null)}>abbrechen</button></div>
              {neu.kunde && <div className="hw blau">Das Auto kommt zu <b>{neu.kunde.anzeigename}</b> ({neu.kunde.kundennr}). <button className="link" onClick={() => setNeu({ ...neu, kunde: null })}>Doch ein anderer Kunde</button></div>}
              <div className="form">
                {[['vorname', 'Vorname'], ['nachname', 'Nachname'], ['firmenname', 'Firma (falls Gewerbe)'], ['mobil', 'Handy', 'tel'], ['email', 'E-Mail', 'email'],
                  ['strasse', 'Straße'], ['plz', 'PLZ', 'numeric'], ['ort', 'Ort'], ['kennzeichen', 'Kennzeichen'], ['marke', 'Marke'], ['modell', 'Modell'], ['fin', 'FIN'],
                  ['hsn', 'HSN'], ['tsn', 'TSN'], ['kraftstoff', 'Kraftstoff'], ['erstzulassung', 'Erstzulassung', 'date'], ['naechste_hu', 'Nächste HU', 'monat']].filter(([k]) => !neu.kunde || !KUNDENFELD.includes(k)).map(([k, l, t]) => (t === 'date' || t === 'monat')
                  ? <Field key={k} label={l}><DatumEin monat={t === 'monat'} value={neu[k] || ''} onChange={(e) => setNeu({ ...neu, [k]: e.target.value })} /></Field> : (
                  <Field key={k} label={l} hint={k === 'fin' ? finHinweis(neu.fin) : ''}><input value={neu[k] || ''} type={t === 'email' || t === 'tel' ? t : 'text'} inputMode={t === 'numeric' ? 'numeric' : undefined}
                    onChange={(e) => setNeu({ ...neu, [k]: e.target.value })} /></Field>
                ))}
                {!neu.kunde && <Field label="Land"><select value={neu.land || 'DE'} onChange={(e) => setNeu({ ...neu, land: e.target.value })}>{laender(neu.land).map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}</select></Field>}
              </div>
              {doppelt && <DoppelKunde treffer={doppelt.treffer} onZurueck={() => setDoppelt(null)} onTrotzdem={() => { trotzdem.current = doppelt.wer; setDoppelt(null); weiter() }}
                onNehmen={(k) => { setNeu({ ...neu, kunde: k, ...Object.fromEntries(KUNDENFELD.map((f) => [f, k[f] || ''])) }); setSigName(''); setDoppelt(null) }} />}
              {bekannt.treffer.map((f) => (
                <div key={f.id} className="hw gelb">
                  {f.kennzeichen || f.fin} ist schon bei <b>{f.kunde?.anzeigename}</b> hinterlegt.
                  <div className="halle-knoepfe"><Btn className="gross" onClick={() => run(() => waehlen(f.id))}>Kunde ist {f.kunde?.anzeigename}</Btn></div>
                  <label className="field check" style={{ minHeight: 44 }}>
                    <input type="checkbox" style={{ width: 24, height: 24, flex: 'none' }} checked={vorher.includes(f.id)} onChange={(e) => setNeu({ ...neu, vorher: e.target.checked ? [...vorher, f.id] : vorher.filter((x) => x !== f.id) })} />
                    <span>Neuer Halter. Beim bisherigen Kunden wird das Auto stillgelegt, seine Aufträge und Rechnungen bleiben dort.</span>
                  </label>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {schritt === 1 && (
        <>
          <div className="halle-karte">
            <h3>Tacho</h3>
            <div className="foto-zeile">
              {z.tacho ? <img src={z.tacho} alt="Tacho" className="vorschau" /> : null}
              <FotoKnopf onFoto={async (b) => tachoFoto(b)} className="gross"><Icon name="kamera" /> Tacho fotografieren</FotoKnopf>
            </div>
            {kmFeld}
            <div className="label">Tank</div>
            <Chips werte={TANK.map((t, i) => [i, t])} aktiv={(w) => z.tank === w} onToggle={(w) => setZ({ ...z, tank: w })} />
            <button type="button" className="pruef-titel leuchten" aria-expanded={leuchten || z.warn.length > 0} onClick={() => setLeuchten(!leuchten)}>
              <b>Leuchtet eine Warnleuchte?</b> <span className="muted">{z.warn.length ? `${z.warn.length} an` : 'keine'}</span></button>
            {(leuchten || z.warn.length > 0) && <PiktoWahl werte={WARNLEUCHTEN.map((w) => [w, w, WARN_ICONS[w]])} aktiv={(w) => z.warn.includes(w)}
              onToggle={(w) => setZ({ ...z, warn: z.warn.includes(w) ? z.warn.filter((x) => x !== w) : [...z.warn, w] })} />}
          </div>

          <div className="halle-karte">
            <h3>Rundgang – 4 Fotos</h3>
            <div className="rundum">
              {SEITEN.map(([k, l]) => (
                <div key={k} className="rundum-feld">
                  {z.fotos[k] ? <img src={z.fotos[k]} alt={l} /> : <div className="leer">{l}</div>}
                  <FotoKnopf onFoto={async (b) => setZ((x) => ({ ...x, fotos: { ...x.fotos, [k]: b } }))} aria-label={`Foto ${l}`}><Icon name="kamera" /> {l}</FotoKnopf>
                </div>
              ))}
            </div>
          </div>

          <div className="halle-karte">
            <h3>Vorschäden</h3>
            <p className="muted" style={{ marginTop: 0 }}>Auf die Stelle tippen, dann Foto und kurze Beschreibung.</p>
            <Skizze punkte={z.schaeden} onTap={(p) => setZ((x) => ({ ...x, schaeden: [...x.schaeden, { ...p, notiz: '', bild: null }] }))} />
            {z.schaeden.map((s, i) => (
              <div key={i} className="schaden-zeile">
                <span className="schaden-nr">{i + 1}</span>
                <input placeholder="z. B. Kratzer Stoßstange" value={s.notiz} aria-label={`Schaden ${i + 1}`}
                  onChange={(e) => setZ((x) => ({ ...x, schaeden: x.schaeden.map((y, j) => (j === i ? { ...y, notiz: e.target.value } : y)) }))} />
                {s.bild ? <img src={s.bild} alt="" className="mini" /> :
                  <FotoKnopf onFoto={async (b) => setZ((x) => ({ ...x, schaeden: x.schaeden.map((y, j) => (j === i ? { ...y, bild: b } : y)) }))}>📷</FotoKnopf>}
                <button className="link" aria-label="entfernen" onClick={() => setZ((x) => ({ ...x, schaeden: x.schaeden.filter((_, j) => j !== i) }))}>✕</button>
              </div>
            ))}
          </div>

          <div className="halle-karte">
            <h3>Schlüssel & Sonstiges</h3>
            <div className="form">
              {fachFeld}{fachHinweis}
              <Field label="Wertsachen im Auto"><input value={z.wertsachen} onChange={(e) => setZ({ ...z, wertsachen: e.target.value })} placeholder="keine" /></Field>
            </div>
            <div className="label">Felgenschloss-Schlüssel</div>
            <Chips werte={[[true, 'dabei'], [false, 'nicht dabei']]} aktiv={(w) => z.felgenschloss === w} onToggle={(w) => setZ({ ...z, felgenschloss: w })} />
            <div className="label">Serviceheft</div>
            <Chips werte={[[true, 'dabei'], [false, 'nicht dabei']]} aktiv={(w) => z.serviceheft === w} onToggle={(w) => setZ({ ...z, serviceheft: w })} />
          </div>
        </>
      )}

      {schritt === 2 && <>
        {ansprechen}
        <DurchsichtFelder punkte={punkte} setPunkte={setPunkte} bilder={bilder} setBilder={setBilder} />
        <div className="halle-karte"><h3>Gleich mitmachen?</h3>
          <PiktoWahl werte={Object.entries(EXTRAS).filter(([k]) => !vorschlaege.some((v) => v.key === k)).map(([k, e]) => [k, e.name, e.icon])} aktiv={(w) => extras.includes(w)} onToggle={extra} /></div>
      </>}

      {schritt === 3 && <>
        {kurz && <div className="halle-karte"><div className="form">{kmFeld}{fachFeld}{fachHinweis}</div></div>}
        <div className="halle-karte">
          <h3>Was soll gemacht werden?</h3>
          <textarea className="gross" rows={5} value={auf.wunsch} onChange={(e) => setAuf({ ...auf, wunsch: e.target.value })} aria-label="Kundenwunsch"
            placeholder="z. B. Inspektion, Bremsen vorne quietschen, Winterreifen montieren" />
          <div style={{ marginTop: 8 }}><Diktat onText={(t) => setAuf((x) => ({ ...x, wunsch: [x.wunsch, t].filter(Boolean).join(' ') }))} /></div>
          <div className="form" style={{ marginTop: 12 }}>
            <Field label="Kostengrenze netto (€)" hint="Bis zu diesem Betrag ohne Rückfrage">
              <input className="gross" inputMode="decimal" value={auf.grenze} onChange={(e) => setAuf({ ...auf, grenze: e.target.value })} placeholder="keine" />
            </Field>
            <Field label="Abholung geplant"><ZeitpunktEin value={auf.abholung} onChange={(e) => setAuf({ ...auf, abholung: e.target.value })} /></Field>
          </div>
          {annahmePakete.length > 0 && <PaketKacheln pakete={annahmePakete} gewaehlt={auf.pakete}
            um={(w) => setAuf((x) => ({ ...x, pakete: x.pakete.includes(w) ? x.pakete.filter((y) => y !== w) : [...x.pakete, w], wunsch: x.wunsch || pakete.find((p) => p.id === w)?.name || '' }))} />}
          <div className="label">Kunde erreichen per <span className="muted">(mehrere möglich)</span></div>
          <Chips werte={KONTAKT} aktiv={(w) => kontaktListe(auf.kontakt).includes(w)} onToggle={(w) => setAuf((x) => ({ ...x, kontakt: kontaktWechseln(x.kontakt, w) }))} />
        </div>
        {kurz && ansprechen}
        {angebote.length > 0 && <div className="halle-karte">
          <h3>Unsere Empfehlungen für Ihr Auto</h3>
          <p className="muted" style={{ marginTop: 0 }}>Gemeinsam mit dem Kunden durchgehen. „Ja“ kommt sofort in den Auftrag, bei „Überlegt noch“ kann er später per Link zusagen. Preise {satz ? 'inkl. MwSt.' : 'ohne MwSt. (§ 19 UStG)'}</p>
          <AngebotsListe liste={angebote} antworten={antworten} setAntworten={setAntworten} preise={preise} setPreise={setPreise} satz={satz} gruende={Object.fromEntries(vorschlaege.map((v) => [v.key, v.grund]))} />
        </div>}
      </>}

      {schritt === 4 && (
        <>
          <div className="halle-karte">
            <h3>Zusammenfassung</h3>
            <dl className="kv">
              <dt>Kunde</dt><dd>{name}</dd>
              <dt>Fahrzeug</dt><dd>{fz?.kennzeichen || neu?.kennzeichen} {[fz?.marke || neu?.marke, fz?.modell || neu?.modell].filter(Boolean).join(' ')}</dd>
              <dt>km</dt><dd>{kmZahl ? num(kmZahl) : '–'}</dd>
              <dt>Tank</dt><dd>{z.tank != null ? TANK[z.tank] : '–'}</dd>
              <dt>Warnleuchten</dt><dd>{z.warn.join(', ') || (erfasst ? 'keine' : 'nicht aufgenommen')}</dd>
              <dt>Vorschäden</dt><dd>{z.schaeden.length ? z.schaeden.map((s, i) => `${i + 1}. ${s.notiz || 'markiert'}`).join(' · ') : erfasst ? 'keine' : 'nicht aufgenommen'}</dd>
              <dt>Durchsicht</dt><dd>{Object.keys(punkte).length ? befunde.map((k) => `${befundText(k, punkte[k])} (${punkte[k].s === 'jetzt' ? 'jetzt nötig' : 'bald'})`).join(' · ') || 'nichts aufgefallen' : 'nicht gemacht'}</dd>
              <dt>Fotos</dt><dd>{Object.keys(z.fotos).length + (z.tacho ? 1 : 0) + z.schaeden.filter((s) => s.bild).length + befunde.filter((k) => bilder[punkte[k].foto]).length}</dd>
              <dt>Auftrag</dt><dd>{auf.wunsch}{auf.pakete.length > 0 && <div className="muted">Pakete: {auf.pakete.map((id) => pakete.find((p) => p.id === id)?.name).join(', ')}</div>}</dd>
              {zugesagt.length > 0 && <><dt>Zusätzlich beauftragt</dt><dd>{zugesagt.map((a) => <div key={a.key}>{antworten[a.key].text || a.arbeit} · <b>{nettoAus(antworten[a.key].brutto, satz) > 0 ? eur(bruttoAus(nettoAus(antworten[a.key].brutto, satz), satz)) : 'Preis fehlt noch'}</b></div>)}</dd></>}
              <dt>Kostengrenze</dt><dd>{auf.grenze ? (zahlOder(auf.grenze) == null ? <b className="fehler">bitte prüfen: {auf.grenze}</b> : `${eur(zahlOder(auf.grenze))} netto`) : 'Rücksprache bei Mehrkosten'}</dd>
            </dl>
            {kurz && <Btn onClick={() => { setKurz(false); setSchritt(1); window.scrollTo(0, 0) }}>Doch Zustand und Durchsicht aufnehmen</Btn>}
          </div>
          <div className="halle-karte">
            <h3>Unterschrift Kunde</h3>
            <Field label="Name"><input className="gross" value={sigName} onChange={(e) => setSigName(e.target.value)} /></Field>
            <Unterschrift onChange={setSig} />
            <label className="field check" style={{ padding: '10px 0 0' }}>
              <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
              <span>Ich erteile den Auftrag{zugesagt.length > 0 && ' samt den zusätzlich beauftragten Arbeiten'}{erfasst && ' und bestätige den Zustand inkl. Vorschäden'}. Meine Daten und die Fotos werden zur Auftragsabwicklung gespeichert.</span>
            </label>
            {(neu ? !neu.kunde && neu.email : fz?.kunde?.email && fz.kunde.erinnerung_ok !== false) && <p className="muted" style={{ margin: '8px 0 0' }}>{WIDERSPRUCH_HINWEIS}</p>}
          </div>
        </>
      )}

      <div className="halle-fuss">
        {schritt < SCHRITTE.length - 1
          ? <Btn className="gross primary" onClick={weiter} disabled={busy || sucht}>Weiter →</Btn>
          : <Btn className="gross primary" onClick={abschliessen} disabled={busy}>{busy ? 'Speichert …' : '✔ Annehmen & speichern'}</Btn>}
      </div>
      {termin && <Badge>Termin vom {datum(termin.termin || termin.annahme_am)}</Badge>}
    </div>
  )
}
