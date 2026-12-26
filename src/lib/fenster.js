/**
 * Zweites Fenster für den zweiten Bildschirm. Beide Fenster reden über einen BroadcastChannel miteinander:
 *  „neu“   = hier wurde etwas gespeichert, das andere Fenster lädt nach
 *  „zeige“ = Kunde oder Auftrag im Hauptfenster öffnen (das zweite bleibt auf seinem Plan stehen)
 * Übertragen werden nur Seitenadressen der App, keine Daten.
 */
export const ZWEIT = 'werkstatt-zweites-fenster'
const da = typeof window !== 'undefined'
export const EINGABE = 'werkstatt-eingabe-fenster'
/** Dritter Bildschirm: Hier wird getippt, Aufträge und Kunden öffnen gleich in diesem Fenster */
export const istEingabe = () => da && window.name === EINGABE
/** Jedes zusätzliche Fenster, also nicht das Hauptfenster */
export const istZweites = () => da && (window.name === ZWEIT || istEingabe())
let kanal
const leitung = () => { if (kanal === undefined) { try { kanal = new BroadcastChannel('werkstatt-fenster') } catch { kanal = null } } return kanal }

/** Nur Adressen der App selbst annehmen */
export const pfadGueltig = (p) => typeof p === 'string' && p.length < 300 && /^\/(?!\/)[\w/?=&%.-]*$/.test(p)
/** Einzelheiten gehören ins Hauptfenster, Übersichten bleiben im zweiten */
export const istEinzelheit = (p) => /^\/(auftraege|kunden|rechnungen|fahrzeug|halle|wareneingang)\/[^/]+/.test(p)

export function zweitesOeffnen(pfad, name = ZWEIT) {
  const s = window.screen, w = Math.min(1600, s.availWidth), h = Math.min(1000, s.availHeight)
  const links = s.isExtended ? (s.availLeft || 0) + s.availWidth * (name === EINGABE ? 2 : 1) + 20 : Math.max(0, (s.availLeft || 0) + s.availWidth - w)
  const f = window.open(`${window.location.pathname}${window.location.search}#${pfad}`, name, `popup=yes,width=${w},height=${h},left=${links},top=${s.availTop || 0}`)
  f?.focus()
  return !!f
}

/* ---------- Gespeichert: dem anderen Fenster Bescheid geben ---------- */
// Nur Schreibendes. Lesende Funktionen laufen auch als POST; würden sie melden, lüden sich die Fenster gegenseitig endlos nach
const LESEN = /_(lesen|liste|stand|zaehler|ich|angaben|vorschau|loeschvorschau|auskunft|slots|woche|tag|monat|monate|abfrage|status|kosten|preis|offen|abgleich|gelesen|pfand|melden)$|^(portal_|freigabe_|pruefe_|termin_|aktion_|uebersicht_|sicherung_|zugang_|sitzung)/
export function schreibt(url, methode) {
  const m = String(methode || 'GET').toUpperCase()
  if (m === 'GET' || m === 'HEAD') return false
  const pfad = /\/rest\/v1\/(rpc\/)?([\w]+)/.exec(String(url))
  if (!pfad) return false
  return pfad[1] ? !LESEN.test(pfad[2]) : !/^(meldung|push_abo|app_fehler)/.test(pfad[2])
}
let uhr
export function gespeichertMelden() {
  clearTimeout(uhr)
  uhr = setTimeout(() => leitung()?.postMessage({ art: 'neu' }), 400)
}

/** Im zweiten Fenster: Hauptfenster bitten. true, wenn es übernimmt; sonst (geschlossen, Eingaben offen) hier öffnen */
export function imHauptfenster(pfad) {
  const k = leitung()
  if (!k || !pfadGueltig(pfad)) return Promise.resolve(false)
  const id = `${Date.now()}-${Math.random()}`
  return new Promise((fertig) => {
    const ende = (ja) => { clearTimeout(t); k.removeEventListener('message', hoer); fertig(ja) }
    const hoer = (e) => { if (e.data?.art === 'ok' && e.data.id === id) ende(true) }
    const t = setTimeout(() => ende(false), 500)
    k.addEventListener('message', hoer)
    k.postMessage({ art: 'zeige', pfad, id })
  })
}
/** frei(): darf die Seite jetzt wechseln? */
export function fensterHoeren({ zeige, frei }) {
  const k = leitung()
  if (!k) return () => {}
  let zuletzt = 0, spaeter
  const hoer = (e) => {
    if (e.data?.art === 'neu') {
      clearTimeout(spaeter)
      const los = () => { zuletzt = Date.now(); window.dispatchEvent(new Event('werkstatt-neu-laden')) }
      spaeter = setTimeout(los, Math.max(0, 1500 - (Date.now() - zuletzt)))   // höchstens alle 1,5 Sekunden
    }
    if (e.data?.art === 'zeige' && zeige && !istZweites() && pfadGueltig(e.data.pfad) && frei()) { k.postMessage({ art: 'ok', id: e.data.id }); zeige(e.data.pfad) }
  }
  k.addEventListener('message', hoer)
  return () => { clearTimeout(spaeter); k.removeEventListener('message', hoer) }
}
