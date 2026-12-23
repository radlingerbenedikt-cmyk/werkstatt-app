import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { useNavigate } from 'react-router-dom'
import { supabase, q } from './supabase'
import { Btn, lesbar, useDialog, useToast } from './ui'
import { neuesAktualisieren } from './lib/neues'
import { abarbeiten, abonnieren, istOffline, setSimuliert, verwerfen } from './lib/offline'

const SCHLUESSEL = 'werkstatt-meldung-gelesen'
const hoerer = new Set()
let liste = []
const lesen = () => { try { return Number(localStorage.getItem(SCHLUESSEL) || 0) } catch { return 0 } }
const merken = (id) => { try { localStorage.setItem(SCHLUESSEL, String(id)) } catch { /* egal */ } }

/** Hinweis auf dem Gerät – über den Service Worker (geht auch, wenn der Tab im Hintergrund ist) */
export async function geraeteHinweis(titel, text, link) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false
    const reg = await navigator.serviceWorker?.getRegistration?.()
    if (reg) await reg.showNotification(titel, { body: text, icon: 'icon-192.png', data: { link } })
    else new Notification(titel, { body: text })
    return true
  } catch { return false }
}

/** Fragt regelmäßig neue Meldungen ab (Freigaben, Posteingang …) und zeigt sie an */
export function MeldungenWaechter({ intervall = 20000, ich }) {
  const toast = useToast()
  const toastRef = useRef(toast)
  toastRef.current = toast
  useEffect(() => {
    let aus = false
    const holen = async () => {
      if (aus || istOffline()) return
      try {
        const neu = await q(supabase.from('meldung').select('*').gte('erstellt_am', new Date(Date.now() - 2 * 86400000).toISOString()).order('id', { ascending: false }).limit(20))
        liste = neu
        hoerer.forEach((f) => f(liste))
        const zuletzt = lesen()
        const frisch = neu.filter((m) => m.id > zuletzt).reverse()
        if (zuletzt === 0) { merken(neu[0]?.id ?? -1); return }   // erster Start: nicht alles alte melden
        if (frisch.length) neuesAktualisieren().catch(() => {})
        for (const m of frisch) {
          if (ich && m.von === ich) continue   // selbst ausgelöst
          toastRef.current.ok(`🔔 ${m.titel}`)
          if (document.hidden) geraeteHinweis(m.titel, m.text, m.link)
        }
        if (frisch.length) merken(frisch[frisch.length - 1].id)
      } catch { /* später nochmal */ }
    }
    holen()
    const t = setInterval(holen, intervall)
    return () => { aus = true; clearInterval(t) }
  }, [intervall, ich])
  return null
}

/** Letzte Meldungen (für die Halle) */
export function Meldungsliste() {
  const nav = useNavigate()
  const [l, setL] = useState(liste)
  useEffect(() => { hoerer.add(setL); return () => hoerer.delete(setL) }, [])
  const heute = l.filter((m) => Date.now() - new Date(m.erstellt_am) < 24 * 3600000).slice(0, 4)
  if (!heute.length) return null
  return (
    <div className="halle-karte meldungen">
      <h3><Icon name="glocke" /> Neu</h3>
      {heute.map((m) => (
        <button key={m.id} className="meldung" onClick={() => m.link && nav(m.link.replace(/^#/, ''))}>
          <b>{m.titel}</b><span className="muted">{m.text}</span>
          <small className="muted">{new Date(m.erstellt_am).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</small>
        </button>
      ))}
    </div>
  )
}

/** Leiste oben: offline / Änderungen warten / werden übertragen */
export function OfflineLeiste() {
  const [st, setSt] = useState({ offline: false, anzahl: 0 })
  const dialog = useDialog()
  const toast = useToast()
  useEffect(() => abonnieren(setSt), [])
  const h = st.wartestatus?.haengt
  const weg = async () => {
    if (!(await dialog.confirm(`„${h.was}“ endgültig verwerfen? Diese Änderung wurde nicht gespeichert und muss bei Bedarf neu eingegeben werden. Die übrigen Änderungen werden danach übertragen.`, { ok: 'Verwerfen', danger: true }))) return false
    if (!(await verwerfen(h.id))) toast.err('Der Vorgang wird gerade übertragen oder ist schon erledigt.')
  }
  if (!st.offline && st.anzahl === 0 && !st.speicherfehler) return null
  return (
    <div role="status" aria-live="polite" className={`offline-leiste ${st.offline ? 'aus' : ''}`}>
      {st.speicherfehler || st.anzahl == null ? <span>Lokale Warteschlange nicht lesbar – bitte App nicht zurücksetzen.</span> : st.blockiert ? <span>Übertragung gestoppt{h ? ` bei „${h.was}“: ${lesbar(h.grund) || 'unbekannter Grund'}` : '.'} · {st.anzahl} {st.anzahl === 1 ? 'Änderung bleibt' : 'Änderungen bleiben'} auf dem Gerät gespeichert.</span> : st.offline
        ? <span><Icon name="funk" /> Offline{st.simuliert ? ' (Test)' : ''}{st.anzahl ? ` – ${st.anzahl} Änderung${st.anzahl === 1 ? '' : 'en'} warten auf Netz` : ' – Änderungen werden auf dem Gerät gespeichert'}</span>
        : <span>{st.laeuft ? '⏳ Übertrage' : '⏳'} {st.anzahl} Änderung{st.anzahl === 1 ? '' : 'en'} …</span>}
      {st.wartestatus?.aeltesteMinuten >= 1 && <span>Ältester Vorgang: {st.wartestatus.aeltesteMinuten} Min.</span>}
      {!st.offline && st.anzahl > 0 && !st.laeuft && <Btn className="small" onClick={() => abarbeiten(true)}>Jetzt senden</Btn>}
      {!st.offline && h && !st.laeuft && <Btn className="small" onClick={weg}>Verwerfen</Btn>}
      {st.simuliert && <Btn className="small" onClick={() => { setSimuliert(false); window.location.reload() }}>Offline-Test beenden</Btn>}
    </div>
  )
}

/* ---------- Push-Nachrichten aufs Handy (auch wenn die App zu ist) ---------- */
const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY
const b64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), (c) => c.charCodeAt(0))

export function pushStatus() {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'nicht_unterstuetzt'
  if (!VAPID) return 'nicht_eingerichtet'
  if (Notification.permission === 'denied') return 'blockiert'
  return 'bereit'
}

export async function pushAktivieren() {
  if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') throw new Error('Benachrichtigungen wurden nicht erlaubt.')
  const reg = await navigator.serviceWorker.ready
  const abo = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) })
  const j = abo.toJSON()
  const geraet = /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone/iPad' : /Android/.test(navigator.userAgent) ? 'Android' : /Mac/.test(navigator.userAgent) ? 'Mac' : /Windows/.test(navigator.userAgent) ? 'Windows-PC' : 'Gerät'
  const da = await q(supabase.from('push_abo').select('id').eq('endpoint', j.endpoint))
  if (da.length) await q(supabase.from('push_abo').update({ aktiv: true, p256dh: j.keys.p256dh, auth: j.keys.auth }).eq('id', da[0].id))
  else await q(supabase.from('push_abo').insert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, geraet }))
}
