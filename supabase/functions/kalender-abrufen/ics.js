// Liest eine Kalenderdatei (iCalendar, RFC 5545), wie Google sie unter der „Privatadresse im iCal-Format“ ausgibt.
// Ohne fremde Bibliothek; läuft in der Edge Function und in den Tests.

export const ZONE = 'Europe/Berlin'
const TAG = 86400000
const WT = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 }

/** Nur die geheime (oder öffentliche) iCal-Adresse von Google. Alles andere fragt der Server nie ab */
export const ADRESSE = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[A-Za-z0-9%._+@-]{3,250}\/(private-[A-Za-z0-9]{8,80}|public)\/(basic|full)\.ics$/
export const adresseOk = (a) => typeof a === 'string' && ADRESSE.test(a)

const formate = new Map()
function format(zone) {
  if (!formate.has(zone)) {
    let f
    try { f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }) } catch { f = null }
    formate.set(zone, f || format(ZONE))
  }
  return formate.get(zone)
}
/** Zeitpunkt → „Wanduhr“ dieser Zone, als wäre sie UTC */
function wand(ms, zone) {
  if (zone === 'UTC') return ms
  const t = Object.fromEntries(format(zone).formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]))
  return Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second)
}
/** Wanduhr dieser Zone → Zeitpunkt (zweimal genähert wegen der Zeitumstellung) */
export function zeitpunkt(w, zone) {
  if (zone === 'UTC') return w
  let ms = w - (wand(w, zone) - w)
  ms += w - wand(ms, zone)
  return ms
}

/** Kürzt nach ganzen Zeichen: Ein halbes Emoji nähme die Datenbank nicht an */
const kurz = (s, n) => [...s.slice(0, n * 2).toWellFormed()].slice(0, n).join('')
const text = (v) => v.replace(/\\([nN,;\\])/g, (_, z) => (/n/i.test(z) ? ' ' : z)).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()

function zeile(l) {
  let i = 0, zitat = false
  for (; i < l.length; i++) { if (l[i] === '"') zitat = !zitat; else if (l[i] === ':' && !zitat) break }
  if (i >= l.length) return null
  const [name, ...rest] = l.slice(0, i).split(';'), par = {}
  for (const p of rest) { const k = p.indexOf('='); if (k > 0) par[p.slice(0, k).toUpperCase()] = p.slice(k + 1).replace(/"/g, '') }
  return { name: name.toUpperCase(), par, wert: l.slice(i + 1) }
}
/** DTSTART & Co. → { w: Wanduhr, zone, ganz } */
function datum(z, standard) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(z.wert.trim())
  if (!m) return null
  const w = Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0))
  if (new Date(w).getUTCMonth() !== m[2] - 1) return null
  return { w, ganz: m[4] === undefined, zone: m[4] === undefined ? standard : m[7] ? 'UTC' : z.par.TZID || standard }
}
function dauer(v) {
  const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim())
  if (!m || m[1] === '-') return 0
  return ((+(m[2] || 0) * 7 + +(m[3] || 0)) * 86400 + +(m[4] || 0) * 3600 + +(m[5] || 0) * 60 + +(m[6] || 0)) * 1000
}

function* tageIm(j, m, regel, standardTag) {   // passende Tage eines Monats als Wanduhr 0 Uhr, aufsteigend
  const letzter = new Date(Date.UTC(j, m + 1, 0)).getUTCDate(), l = new Set()
  if (regel.BYMONTHDAY) for (const x of regel.BYMONTHDAY.split(',').map(Number)) { const t = x < 0 ? letzter + x + 1 : x; if (t >= 1 && t <= letzter) l.add(t) }
  if (regel.BYDAY) {
    const nachTag = new Set()
    for (const x of regel.BYDAY.split(',')) {
      const r = /^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/.exec(x.trim()); if (!r) continue
      const alle = []; for (let t = 1; t <= letzter; t++) if (new Date(Date.UTC(j, m, t)).getUTCDay() === WT[r[2]]) alle.push(t)
      const n = Number(r[1] || 0)
      for (const t of n ? [alle.at(n > 0 ? n - 1 : n)] : alle) if (t && !(n > alle.length)) nachTag.add(t)
    }
    if (regel.BYMONTHDAY) { for (const t of [...l]) if (!nachTag.has(t)) l.delete(t) } else nachTag.forEach((t) => l.add(t))
  }
  if (!regel.BYMONTHDAY && !regel.BYDAY && standardTag <= letzter) l.add(standardTag)
  let tage = [...l].sort((a, b) => a - b)
  if (regel.BYSETPOS) tage = regel.BYSETPOS.split(',').map(Number).map((p) => tage.at(p > 0 ? p - 1 : p)).filter(Boolean).sort((a, b) => a - b)
  for (const t of tage) yield Date.UTC(j, m, t)
}

/** Alle Starts einer Serie als Wanduhr, aufsteigend; der Aufrufer bricht ab */
function* serie(start, regel) {
  const uhr = start % TAG, tag0 = start - uhr, schritt = Math.max(1, parseInt(regel.INTERVAL, 10) || 1), d = new Date(tag0)
  const monate = regel.BYMONTH ? regel.BYMONTH.split(',').map((x) => Number(x) - 1) : null
  const wochentage = regel.BYDAY ? regel.BYDAY.split(',').map((x) => WT[x.trim().slice(-2)]).filter((x) => x !== undefined) : null
  if (regel.FREQ === 'DAILY') {
    for (let t = tag0; ; t += schritt * TAG) { const x = new Date(t); yield (!wochentage || wochentage.includes(x.getUTCDay())) && (!monate || monate.includes(x.getUTCMonth())) ? t + uhr : null }
  } else if (regel.FREQ === 'WEEKLY') {
    const erster = WT[regel.WKST] ?? 1, versatz = (x) => (x - erster + 7) % 7
    const tage = (wochentage || [d.getUTCDay()]).map(versatz).sort((a, b) => a - b)
    for (let w = tag0 - versatz(d.getUTCDay()) * TAG; ; w += schritt * 7 * TAG) for (const x of tage) { const t = w + x * TAG; yield t >= tag0 && (!monate || monate.includes(new Date(t).getUTCMonth())) ? t + uhr : null }
  } else if (regel.FREQ === 'MONTHLY') {
    for (let n = 0; ; n += schritt) {
      const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)); yield null
      if (!monate || monate.includes(x.getUTCMonth())) for (const t of tageIm(x.getUTCFullYear(), x.getUTCMonth(), regel, d.getUTCDate())) yield t >= tag0 ? t + uhr : null
    }
  } else if (regel.FREQ === 'YEARLY') {
    for (let j = d.getUTCFullYear(); ; j += schritt) { yield null; for (const m of (monate || [d.getUTCMonth()]).slice().sort((a, b) => a - b)) for (const t of tageIm(j, m, regel, d.getUTCDate())) yield t >= tag0 ? t + uhr : null }
  } else yield start
}

/**
 * Kalenderdatei → einzelne Termine zwischen von und bis (ms), Serien ausgerechnet.
 * Ergebnis: [{ schluessel, start, ende (ISO), ganztags, titel, ort, belegt }], nach Beginn sortiert.
 */
export function icsLesen(inhalt, von, bis, { hoechstens = 2000, jetzt = von } = {}) {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(inhalt)) throw new Error('Google hat keine Kalenderdatei geliefert.')
  let zone = ZONE, e = null, tiefe = 0
  const alle = []
  for (const l of inhalt.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
    const z = zeile(l); if (!z) continue
    if (z.name === 'BEGIN') { if (!e && z.wert.trim().toUpperCase() === 'VEVENT') { e = { aus: new Set() }; tiefe = 0 } else if (e) tiefe++; continue }
    if (z.name === 'END') { if (e && tiefe === 0) { if (e.start) alle.push(e); e = null } else if (e) tiefe--; continue }
    if (z.name === 'X-WR-TIMEZONE' && !e) { try { new Intl.DateTimeFormat('en', { timeZone: z.wert.trim() }); zone = z.wert.trim() } catch { /* unbekannte Zone: Berlin */ } continue }
    if (!e || tiefe) continue
    if (z.name === 'DTSTART') e.start = datum(z, zone)
    else if (z.name === 'DTEND') e.ende = datum(z, zone)
    else if (z.name === 'DURATION') e.dauer = dauer(z.wert)
    else if (z.name === 'UID') e.uid = kurz(text(z.wert), 200)
    else if (z.name === 'SUMMARY') e.titel = kurz(text(z.wert), 200)
    else if (z.name === 'LOCATION') e.ort = kurz(text(z.wert), 200)
    else if (z.name === 'STATUS') e.weg = z.wert.trim().toUpperCase() === 'CANCELLED'
    else if (z.name === 'TRANSP') e.frei = z.wert.trim().toUpperCase() === 'TRANSPARENT'
    else if (z.name === 'RECURRENCE-ID') e.statt = datum(z, zone)
    else if (z.name === 'EXDATE') for (const w of z.wert.split(',')) { const x = datum({ ...z, wert: w }, zone); if (x) e.aus.add(zeitpunkt(x.w, x.zone)) }
    else if (z.name === 'RRULE') e.regel = Object.fromEntries(z.wert.trim().toUpperCase().split(';').map((p) => p.split('=')))
  }
  const ersetzt = new Set(alle.filter((x) => x.statt).map((x) => `${x.uid}|${zeitpunkt(x.statt.w, x.statt.zone)}`))
  const fertig = new Map()
  const laenge = (x) => { const { zone: z, ganz } = x.start; return x.ende ? (ganz ? x.ende.w - x.start.w : zeitpunkt(x.ende.w, x.ende.zone) - zeitpunkt(x.start.w, z)) : x.dauer ?? (ganz ? TAG : 0) }
  const dazu = (x, w) => {
    const { zone: z, ganz } = x.start, start = zeitpunkt(w, z), lang = laenge(x)
    const ende = Math.max(start, ganz ? zeitpunkt(w + Math.max(TAG, lang), z) : start + lang)
    if (x.weg || !(Math.abs(ende) < 8e15) || start >= bis || ende < von || (ende === von && ende > start)) return
    const schluessel = `${x.uid || x.titel || ''}|${start}`
    fertig.set(schluessel, { schluessel, start: new Date(start).toISOString(), ende: new Date(ende).toISOString(), ganztags: ganz, titel: x.titel || '(ohne Titel)', ort: x.ort || '', belegt: !x.frei })
  }
  for (const x of alle) {
    if (!x.regel || x.statt) { dazu(x, x.start.w); continue }
    const anzahl = parseInt(x.regel.COUNT, 10) || Infinity
    const u = x.regel.UNTIL && datum({ wert: x.regel.UNTIL, par: {} }, x.start.zone)
    const schluss = u ? zeitpunkt(u.ganz && !x.start.ganz ? u.w + TAG - 1000 : u.w, u.zone) : Infinity
    // Was sicher vor dem Zeitraum endet, wird nur gezählt: Zeitzonen umzurechnen ist teuer, und Serien laufen oft seit Jahren
    const frueh = von - Math.max(TAG, laenge(x) || 0) - 3 * TAG
    let n = 0, runden = 0
    for (const w of serie(x.start.w, x.regel)) {
      if (++runden > 40000) break
      if (w === null) continue
      if (w < frueh) { if (++n >= anzahl) break; continue }
      const ms = zeitpunkt(w, x.start.zone)
      if (ms > schluss || ++n > anzahl || ms >= bis) break
      if (!x.aus.has(ms) && !ersetzt.has(`${x.uid}|${ms}`)) dazu(x, w)
    }
  }
  // Zu viele: zuerst fällt Vergangenes weg, dann das am weitesten Entfernte. Sonst fehlten gerade die Termine, die online sperren
  const ab = new Date(jetzt - TAG).toISOString(), l = [...fertig.values()].sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.schluessel < b.schluessel ? -1 : 1))
  return l.length <= hoechstens ? l : [...l.filter((x) => x.ende >= ab), ...l.filter((x) => x.ende < ab).reverse()].slice(0, hoechstens).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0))
}
