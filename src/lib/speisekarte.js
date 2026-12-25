import { fahrzeugBereich } from './etiketten.js'
// Speisekarte: Codes lesen und Auto finden. Reine Logik, testbar. Die Arbeiten selbst stehen in speisekarte-liste.js, damit sie nicht im Startpaket landen.
// Codes auf Karte und Aufklebern: S-12 = Nummer 12, B-1a2b3c4d = Bühne, AU-2026-00839 = Auftrag, X-WEG / X-ENDE / X-PROBE-YZ = Befehle
/** Gibt es Kleinigkeiten auf der Karte, steht aber keine davon im Auftrag? */
export function ohneZusatz(pakete, positionen) {
  const namen = pakete.filter((p) => p.gruppe !== 'arbeit').map((p) => p.name.trim().toLowerCase())
  return namen.length > 0 && !(positionen || []).some((p) => namen.includes((p.bezeichnung || '').trim().toLowerCase()))
}
/** Festpreis 0 heißt: steht auf der Karte, aber der Preis fehlt noch */
export const preisOffen = (p) => p.festpreis_netto != null && Number(p.festpreis_netto) === 0
export const buehnenCode = (b) => `B-${b.id.slice(0, 8).toUpperCase()}`
const kzNorm = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9ÄÖÜ]/g, '')

/** Was wurde gescannt oder getippt? Handscanner mit US-Tastatur senden „ß“ statt „-“ und vertauschen Y und Z */
export function codeLesen(roh) {
  const text = String(roh || '').trim(), c = text.replace(/ß/g, '-').toUpperCase()
  if (!c || c.length > 80) return null
  if (/^X-PROBE-(YZ|ZY)$/.test(c)) return { art: 'probe', ok: /YZ$/.test(c) && text.includes('-') }
  if (c === 'X-WEG' || c === 'X-ENDE') return { art: 'befehl', was: c.slice(2) }
  let m = /^S-?(\d{1,3})$/.exec(c) || /^(\d{1,3})$/.exec(c)
  if (m) return { art: 'karte', nr: Number(m[1]), code: c.startsWith('S') ? `S-${Number(m[1])}` : m[1] }
  if (/^B-[0-9A-F]{8}$/.test(c)) return { art: 'buehne', code: c }
  if (/^AU-[\dA-Z-]+$/.test(c)) return { art: 'auftrag', nr: c }
  if (fahrzeugBereich(c)) return { art: 'fahrzeug', code: c }
  return { art: 'artikel', code: text }
}

/** Welches Auto ist gemeint? Wirft einen verständlichen Fehler, wenn es nicht eindeutig ist */
export function autoFinden(code, autos, buehnen) {
  if (code.art === 'auftrag') {
    const a = autos.find((x) => x.auftragsnr?.toUpperCase() === code.nr)
    if (!a) throw new Error(`Kein offener Auftrag ${code.nr}`)
    return a
  }
  if (code.art === 'buehne') {
    const b = buehnen.find((x) => buehnenCode(x) === code.code)
    if (!b) throw new Error('Diese Bühne gibt es nicht mehr. Bitte neuen Aufkleber drucken.')
    const da = autos.filter((a) => a.buehne_id === b.id), arbeit = da.filter((a) => a.status === 'in_arbeit')
    const l = arbeit.length ? arbeit : da.filter((a) => a.status === 'angenommen' && (a.unterschrieben_am || a.da_seit))
    if (l.length === 1) return l[0]
    throw new Error(l.length ? `Auf ${b.name} stehen mehrere Autos. Bitte das richtige antippen.` : `Auf ${b.name} steht kein Auto. Im Bühnenplan daraufziehen oder antippen.`)
  }
  const k = kzNorm(code.code), l = k.length >= 4 ? autos.filter((a) => kzNorm(a.fahrzeug?.kennzeichen) === k) : []
  if (l.length > 1) throw new Error('Zu diesem Kennzeichen gibt es mehrere offene Aufträge. Bitte antippen.')
  return l[0] || null
}

/** Es gilt das zuletzt gewählte Auto: gescannt oder als Auftrag geöffnet, sonst das, an dem man eingestempelt ist */
export function aktuellesAuto({ gescannt, seite, stempel }) {
  const l = [gescannt && { ...gescannt, quelle: 'gescannt' }, seite && { ...seite, quelle: 'geöffnet' }].filter(Boolean).sort((a, b) => b.seit - a.seit)
  return l[0] || (stempel ? { id: stempel, quelle: 'eingestempelt' } : null)
}

/** Tastenfolge eines Handscanners erkennen: sehr schnelle Zeichen, dann Enter. Menschen tippen langsamer */
export function scannerErkennung(abstand = 80) {
  let puffer = '', letzte = 0
  return (taste, zeit) => {
    if (taste === 'Shift' || taste === 'CapsLock') return null
    const schnell = zeit - letzte <= abstand
    letzte = zeit
    if (taste === 'Enter' || taste === 'Tab') { const c = puffer; puffer = ''; return schnell && c.length >= 3 ? c : null }
    if (taste.length !== 1) { puffer = ''; return null }
    puffer = schnell ? puffer + taste : taste
    return null
  }
}
