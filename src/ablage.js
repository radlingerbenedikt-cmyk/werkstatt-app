// Ausgangsrechnungen automatisch in Ordner legen: merkt sich die Ordner auf diesem Gerät und gleicht im Hintergrund ab.
import { useSyncExternalStore } from 'react'
import { supabase, q } from './supabase'
import { abgleich, ordnerFehler, seitenweise, ZIELE } from './lib/rechnungsordner'
import { rechnungsDaten } from './lib/rechnungsdaten'
import { xrechnungFehlend, xrechnungXml } from './lib/xrechnung'

export const kannOrdner = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function'

// Kleiner Speicher im Browser: Nur dort lassen sich Ordner-Griffe aufheben
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('werkstatt-ablage', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error) })
const tx = async (modus, fn) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('kv', modus), r = fn(t.objectStore('kv')); t.oncomplete = () => { d.close(); ok(r?.result) }; t.onabort = t.onerror = () => { d.close(); no(t.error) } }) }
const lies = (k) => tx('readonly', (s) => s.get(k)), merke = (k, v) => tx('readwrite', (s) => s.put(v, k)), weg = (k) => tx('readwrite', (s) => s.delete(k))

let stand = { geladen: false, laeuft: '', ziele: {} }
const hoerer = new Set(), setze = (x) => { stand = { ...stand, ...x }; hoerer.forEach((f) => f()) }
export const useAblage = () => useSyncExternalStore((f) => { hoerer.add(f); return () => hoerer.delete(f) }, () => stand)

/** Gemerkte Ordner und ob der Browser sie gerade freigibt */
export async function ablageLaden() {
  const ziele = {}
  if (kannOrdner()) for (const [k] of ZIELE) {
    const z = await lies(k).catch(() => null)
    if (z?.wurzel) ziele[k] = { ...z, erlaubt: (await z.wurzel.queryPermission({ mode: 'readwrite' }).catch(() => 'denied')) === 'granted' }
  }
  setze({ geladen: true, ziele })
}
export async function ordnerWaehlen(key) {
  let wurzel
  try { wurzel = await window.showDirectoryPicker({ id: `rechnungen-${key}`, mode: 'readwrite', startIn: 'documents' }) } catch (e) { if (e?.name === 'AbortError') return false; throw new Error(ordnerFehler(e)) }
  for (const [k, name] of ZIELE) if (k !== key && stand.ziele[k] && await stand.ziele[k].wurzel.isSameEntry(wurzel)) throw new Error(`Diesen Ordner nutzt schon „${name}“. Bitte einen anderen wählen.`)
  await merke(key, { wurzel, name: wurzel.name }); await ablageLaden(); void ablegen()
  return true
}
/** Nur das Merken endet, die Dateien bleiben im Ordner */
export async function ordnerVergessen(key) { await weg(key); await ablageLaden() }
/** Nach einem Neustart fragt der Browser manchmal noch einmal. Geht nur auf einen Klick hin */
export async function freigeben() {
  for (const z of Object.values(stand.ziele)) if (!z.erlaubt) await z.wurzel.requestPermission({ mode: 'readwrite' }).catch(() => {})
  await ablageLaden(); void ablegen()
  return Object.values(stand.ziele).every((z) => z.erlaubt)
}

async function belege(kurz) {
  const [r, pos] = await Promise.all([q(supabase.from('rechnung').select('*').eq('id', kurz.id).single()), q(supabase.from('rechnungsposition').select('*, artikel(artikelnr)').eq('rechnung_id', kurz.id).order('pos'))])
  const original = r.storno_von_id ? await q(supabase.from('rechnung').select('id, rechnungsnr, rechnungsdatum').eq('id', r.storno_von_id).single()) : null
  const d = rechnungsDaten(r, pos.map((p) => ({ ...p, artikelnr: p.artikel?.artikelnr })), { original })
  const { pdfBytes } = await import('./pages/Rechnungen')
  return { pdf: new Uint8Array(await pdfBytes(r, d)), xml: xrechnungFehlend(d).length ? null : new TextEncoder().encode(xrechnungXml(d)) }
}

let nochmal = false
/** Abgleichen. Läuft immer nur einmal je Browser; kommt währenddessen eine Rechnung dazu, folgt gleich noch ein Durchgang */
export async function ablegen(gruendlich = false) {
  const ziele = Object.entries(stand.ziele).filter(([, z]) => z.erlaubt).map(([key, z]) => ({ key, wurzel: z.wurzel }))
  if (!ziele.length || !navigator.onLine) return null
  if (stand.laeuft) { nochmal = true; return null }
  const los = async (schloss) => {
    if (schloss === null) return null   // ein anderes Fenster ist schon dabei
    setze({ laeuft: 'Rechnungen werden abgeglichen …' })
    try {
      const rechnungen = (await seitenweise((von, bis) => q(supabase.from('rechnung').select('id, rechnungsnr, rechnungsdatum').eq('status', 'festgeschrieben').order('kette_nr').range(von, bis)))).reverse()   // neueste zuerst
      const ohneXml = new Set(await lies('ohne-xml').catch(() => null) || [])
      const erg = await abgleich({ ziele, rechnungen, belege, ohneXml, gruendlich, fortschritt: (n, von) => { if (n % 10 === 0) setze({ laeuft: `Rechnung ${n} von ${von} …` }) } })
      await merke('ohne-xml', [...ohneXml])
      for (const { key, wurzel } of ziele) {
        const alt = await lies(key); if (!alt?.wurzel || !(await alt.wurzel.isSameEntry(wurzel))) continue   // inzwischen anderer Ordner gewählt
        const e = erg[key], fehler = e.kaputt || (e.fehler.length ? `${e.fehler.length === 1 ? 'Eine Rechnung fehlt' : `${e.fehler.length} Rechnungen fehlen`} noch: ${e.fehler.slice(0, 3).map((f) => `${f.nr} (${f.text})`).join(', ')}` : '')
        await merke(key, { ...alt, fehler, abweichend: gruendlich ? e.abweichend : alt.abweichend, ...(e.kaputt ? {} : { zuletzt: new Date().toISOString(), anzahl: e.da + e.neu, ohneXml: rechnungen.filter((r) => ohneXml.has(r.id)).length }) })
      }
      return erg
    } catch (e) {
      for (const { key } of ziele) { const alt = await lies(key).catch(() => null); if (alt?.wurzel) await merke(key, { ...alt, fehler: ordnerFehler(e) }).catch(() => {}) }
      return null
    } finally { setze({ laeuft: '' }); await ablageLaden().catch(() => {}) }
  }
  const erg = navigator.locks ? await navigator.locks.request('rechnungsablage', { ifAvailable: true }, los) : await los()
  if (nochmal) { nochmal = false; return ablegen() }
  return erg
}
/** Nach dem Festschreiben aufrufen: kurz warten, dann ablegen. Ein Fehler hier darf die Rechnung nie aufhalten */
export const rechnungFertig = () => { setTimeout(() => { ablegen().catch(() => {}) }, 500) }

/** Solange die App offen ist: gleich nach dem Start und dann alle zehn Minuten, damit auch Rechnungen vom Handy ankommen */
export function ablageStarten() {
  if (!kannOrdner()) return () => {}
  const los = () => { ablageLaden().then(() => ablegen()).catch(() => {}) }
  const t = setTimeout(los, 8000), i = setInterval(los, 600000)
  window.addEventListener('online', los)
  return () => { clearTimeout(t); clearInterval(i); window.removeEventListener('online', los) }
}
