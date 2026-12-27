import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { supabase, q, rpc } from './supabase'
import { lesbar, useToast } from './ui'
import { mitCache, versuche } from './lib/offline'
import './lib/offline-jobs'
import { aktuellesAuto, autoFinden, codeLesen, preisOffen, scannerErkennung } from './lib/speisekarte'
import { fahrzeugZuCode, offenerAuftrag } from './lib/fahrzeugcode'
import { laufende } from './lib/stempel'
import useStempel from './useStempel'

/**
 * Nimmt Scans auf jeder Seite an, ohne dass ein Auftrag offen sein muss. Handscanner (USB, Bluetooth, WLAN mit Empfänger) tippen wie eine Tastatur.
 * Auto: zuletzt gescannt (Bühne, Auftrag, Kennzeichen) oder geöffnet, sonst das, an dem man eingestempelt ist.
 */
const Ctx = createContext(null)
export const useScan = () => useContext(Ctx)
const GILT = 5 * 60000   // danach muss das Auto neu gescannt werden, damit nichts beim falschen landet
export const autoName = (a) => a?.fahrzeug?.kennzeichen || a?.auftragsnr || 'Auftrag'

let ton = null
/** Kurz hoch = gebucht, tief = Fehler: In der Halle schaut niemand auf den Bildschirm */
function piep(gut) {
  try {
    ton ||= new (window.AudioContext || window.webkitAudioContext)()
    const o = ton.createOscillator(), g = ton.createGain(), t = ton.currentTime
    o.frequency.value = gut ? 1180 : 220; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + (gut ? .12 : .4))
    o.connect(g).connect(ton.destination); o.start(t); o.stop(t + (gut ? .13 : .42))
  } catch { /* ohne Ton geht es auch */ }
}

/** Gibt es diese Nummer überhaupt? Sonst wartet ein Tippfehler auf ein Auto und fällt erst später auf */
async function karteZu(nr) { return (await q(supabase.from('paket').select('id, name, festpreis_netto').eq('nr', nr).eq('aktiv', true).limit(1)))[0] }
async function codeBekannt(c) {
  if (c.art === 'karte' && await karteZu(c.nr)) return true
  for (const feld of ['ean', 'artikelnr', 'herstellernr']) if ((await q(supabase.from('artikel').select('id').ilike(feld, c.code.replace(/[%_\\]/g, '\\$&')).limit(1))).length) return true
  return c.art !== 'karte' && c.art !== 'artikel'
}

export default function ScanAnbieter({ children }) {
  const toast = useToast(), loc = useLocation(), nav = useNavigate(), stempel = useStempel()
  const [daten, setDaten] = useState({ autos: [], buehnen: [] })
  const [gescannt, setGescannt] = useState(null)      // { id, seit }
  const [warten, setWarten] = useState([])            // Codes, zu denen noch kein Auto gewählt ist
  const [meldung, setMeldung] = useState(null)        // { gut, text }
  const [zaehler, setZaehler] = useState(0)
  const seite = useRef(null), stand = useRef({}), kette = useRef(Promise.resolve()), uhr = useRef(0), letzter = useRef({}), letzteBuchung = useRef(null), wartend = useRef([])
  const aufSeite = loc.pathname === '/scannen'

  const id = /^\/(?:auftraege|halle)\/([0-9a-f-]{36})$/.exec(loc.pathname)?.[1]
  if (seite.current?.id !== id) seite.current = id ? { id, seit: Date.now() } : null
  const wahl = aktuellesAuto({ gescannt, seite: seite.current, stempel: laufende(stempel.liste).find((z) => z.eigen)?.auftrag_id })
  stand.current = { gescannt, wahl, aufSeite }

  const laden = useCallback(async () => {
    const d = await mitCache('scan-autos', async () => {
      const [autos, buehnen] = await Promise.all([
        q(supabase.from('auftrag').select('id, auftragsnr, status, fahrzeug_id, buehne_id, termin, unterschrieben_am, da_seit, kundenwunsch, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)').in('status', ['angenommen', 'in_arbeit', 'fertig'])),
        q(supabase.from('hebebuehne').select('id, name').eq('aktiv', true).order('sort')),
      ])
      return { autos, buehnen }
    })
    setDaten(d)
    return d
  }, [])

  const sagen = (gut, text, zurueck) => {
    piep(gut); setMeldung({ gut, text })
    if (!stand.current.aufSeite) toast[gut ? 'ok' : 'err'](gut && zurueck ? { text, zurueck } : text)
  }
  const zurueck = useCallback((bid) => {
    kette.current = kette.current.then(async () => {
      const text = await rpc('scan_zurueck', { p_id: bid })
      if (letzteBuchung.current === bid) letzteBuchung.current = null
      sagen(true, `Zurückgenommen: ${text}`); fertig()
    }).catch((e) => sagen(false, lesbar(e?.message || String(e))))
    return kette.current
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const fertig = (auftrag) => { setZaehler((n) => n + 1); window.dispatchEvent(new CustomEvent('werkstatt-gebucht', { detail: auftrag })) }
  const merken = (l) => { wartend.current = l; setWarten(l) }

  const waehlen = useCallback((aid) => {
    clearTimeout(uhr.current)
    stand.current.gescannt = aid ? { id: aid, seit: Date.now() } : null
    setGescannt(stand.current.gescannt)
    if (aid) uhr.current = setTimeout(() => setGescannt(null), GILT)
  }, [])
  useEffect(() => () => clearTimeout(uhr.current), [])

  const buchen = async (a, code) => {
    const bid = crypto.randomUUID(), kz = autoName(a)
    const r = await versuche('scan', { id: bid, auftrag_id: a.id, code }, `${kz}: Scan ${code}`)
    if (stand.current.gescannt?.id === a.id) waehlen(a.id)   // Frist beginnt neu
    letzteBuchung.current = r.offline ? null : bid
    const c = codeLesen(code), ohnePreis = !r.offline && c?.art === 'karte' && preisOffen(await karteZu(c.nr).catch(() => null) || {})
    sagen(true, r.offline ? `${kz}: ${code} gemerkt, wird mit Netz gebucht` : `${kz}: ${r.wert.text}${ohnePreis ? '. Preis fehlt noch, bitte im Auftrag eintragen' : ''}`, r.offline ? null : () => zurueck(bid))
    fertig(a.id)
    return true
  }

  const verarbeiten = async (roh, fest) => {
    const c = codeLesen(roh)
    if (!c) return
    if (c.art === 'probe') return sagen(c.ok, c.ok ? 'Der Scanner ist richtig eingestellt' : 'Der Scanner steht auf englischer Tastatur. In seiner Anleitung den Code für „Deutsch / Germany“ scannen.')
    if (c.art === 'befehl') {
      if (c.was === 'ENDE') { merken([]); waehlen(null); return sagen(true, 'Auto abgeschlossen') }
      if (!letzteBuchung.current) throw new Error('Nichts zum Zurücknehmen')
      return void zurueck(letzteBuchung.current)
    }
    if (fest) return buchen(fest, c.code)
    const { autos, buehnen } = await laden()
    const wagen = c.art === 'fahrzeug' ? await fahrzeugZuCode(supabase, q, c.code) : null
    const neu = wagen ? offenerAuftrag(autos, wagen.id) : c.art === 'karte' ? null : autoFinden(c, autos, buehnen)
    if (wagen && !neu) { nav(`/fahrzeug/${wagen.id}`); return sagen(true, `${wagen.kennzeichen || 'Auto'}: kein Auftrag offen, hier ist die Historie`) }
    if (neu) {
      waehlen(neu.id)
      const offen = wartend.current; merken([])
      sagen(true, `Auto: ${autoName(neu)}${neu.kunde ? `, ${neu.kunde.anzeigename}` : ''}`)
      for (const x of offen) await buchen(neu, x)
      return
    }
    const g = stand.current.gescannt, w = aktuellesAuto({ gescannt: g, seite: seite.current, stempel: stand.current.wahl?.quelle === 'eingestempelt' ? stand.current.wahl.id : null })
    const a = w && autos.find((x) => x.id === w.id)
    if (!a && navigator.onLine && !(await codeBekannt(c))) throw new Error(`„${c.code}“ steht weder auf der Speisekarte noch im Lager. Bitte noch einmal scannen oder eintippen.`)
    if (!a) { merken([...wartend.current, c.code]); sagen(false, 'Gemerkt. Jetzt noch die Bühne oder den Auftrag scannen.'); return true }
    return buchen(a, c.code)
  }
  /** Ergebnis true: gebucht oder gemerkt. fest = bestimmter Auftrag (Knopf im Auftrag), sonst das aktuelle Auto */
  const scan = useCallback((roh, fest) => {
    const t = Date.now()
    if (!fest && letzter.current.roh === roh && t - letzter.current.t < 1200) return kette.current   // Scanner hat doppelt ausgelöst
    letzter.current = { roh, t }
    kette.current = kette.current.then(() => verarbeitenRef.current(roh, fest)).catch((e) => sagen(false, lesbar(e?.message || String(e))))
    return kette.current
  }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const verarbeitenRef = useRef(verarbeiten); verarbeitenRef.current = verarbeiten

  useEffect(() => {
    const erkennen = scannerErkennung()
    const taste = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return
      const code = erkennen(e.key, e.timeStamp)
      if (code) { e.preventDefault(); e.stopPropagation(); scan(code) }
    }
    window.addEventListener('keydown', taste, true)
    return () => window.removeEventListener('keydown', taste, true)
  }, [scan])

  const auto = wahl && daten.autos.find((x) => x.id === wahl.id)
  return <Ctx.Provider value={{ scan, zurueck, waehlen, laden, daten, auto: auto ? { ...auto, quelle: wahl.quelle } : null, warten, verwerfen: () => merken([]), meldung, zaehler }}>{children}</Ctx.Provider>
}

/** Seite neu laden, wenn für diesen Auftrag gescannt wurde */
export function useGebucht(auftragId, neuLaden) {
  const f = useRef(neuLaden); f.current = neuLaden
  useEffect(() => {
    const h = (e) => { if (!e.detail || e.detail === auftragId) f.current() }
    window.addEventListener('werkstatt-gebucht', h)
    return () => window.removeEventListener('werkstatt-gebucht', h)
  }, [auftragId])
}
