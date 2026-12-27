// Eine Regel für alle Suchfelder: Groß/klein, Umlaute (Müller = Mueller), Kennzeichen und Nummern
// mit und ohne Trennzeichen (RO-MM 123 = romm123, 5W-30 = 5w30), Telefon in jeder Schreibweise.
const UML = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }
const norm = (x) => String(x ?? '').toLowerCase().normalize('NFC').replace(/[äöüß]/g, (c) => UML[c]).trim()
/** „Jurgen“ soll auch „Jürgen“ finden: ganz ohne Punkte und Akzente */
const flach = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ß/g, 'ss').trim()
/** Nur Buchstaben und Ziffern */
export const kern = (x) => String(x ?? '').normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '')
const KZ = /^[a-zäöü]{1,3}[-\s]+[a-z]{1,2}[-\s]*\d{1,4}[eh]?$/i
/** Ziffern einer Telefonnummer ohne Landesvorwahl und führende Null, sonst '' */
export function telZiffern(x) {
  const s = String(x ?? '').trim()
  if (!/^[+\d][\d\s/().-]*$/.test(s)) return ''
  const z = s.replace(/\(0\)/, '').replace(/^\s*(\+|00)\s*49/, '0').replace(/\D/g, '').replace(/^0+/, '')
  return z.length >= 4 || (z.length === 3 && /^0/.test(s)) ? z : ''
}
const teile = (t) => { const s = String(t ?? '').trim(); return !s ? [] : telZiffern(s) ? [s] : s.split(/\s+/).slice(0, 6) }

/** Trifft der Suchtext auf eines der Felder zu? Mehrere Wörter dürfen in verschiedenen Feldern stehen. */
export function passt(suchtext, felder) {
  const ganz = norm(suchtext)
  if (!ganz) return true
  const f = felder.filter((x) => x != null && x !== '').map((x) => ({ n: norm(x), f: flach(x), k: kern(norm(x)), kz: KZ.test(String(x).trim()), tel: telZiffern(x) }))
  const dicht = (w) => { const k = kern(w); return k.length >= 3 && f.some((x) => (/\d/.test(k) || x.kz) && x.k.includes(k)) }
  if (dicht(ganz)) return true
  return teile(ganz).every((w) => { const z = telZiffern(w); return f.some((x) => x.n.includes(w) || x.f.includes(w) || (z && x.tel.includes(z))) || dicht(w) })
}

/* ---------- dieselbe Regel für Abfragen: grob vorfiltern, danach mit passt() genau ---------- */
export const sauber = (t) => String(t ?? '').replace(/[,()*%\\"]/g, ' ').trim()
const locker = (k) => `%${[...k].join('%')}%`
export const schreibweisen = (w) => [...new Set([w,
  w.replace(/[äöüß]/gi, (c) => UML[c.toLowerCase()]),
  w.replace(/ae|oe|ue|ss/gi, (c) => ({ ae: 'ä', oe: 'ö', ue: 'ü', ss: 'ß' })[c.toLowerCase()]),
  // je ein Vokal als Umlaut, höchstens vier: „Jurgen“ → „Jürgen“
  ...(w.length < 4 ? [] : [...w.matchAll(/[aou](?!e)/gi)].slice(0, 4).map((m) => w.slice(0, m.index) + { a: 'ä', o: 'ö', u: 'ü' }[m[0].toLowerCase()] + w.slice(m.index + 1)))])]

/** Hängt je Wort eine Oder-Bedingung an die Abfrage. nummern: auch ohne Trennzeichen, tel: Telefonfelder */
export function sucheIn(abfrage, suchtext, felder, { nummern = [], tel = [] } = {}) {
  let s = abfrage
  for (const w of teile(sauber(suchtext))) {
    const oder = schreibweisen(w).flatMap((v) => [...felder, ...tel].map((f) => `${f}.ilike.%${v}%`))
    const k = kern(w), z = telZiffern(w)
    if (k.length >= 3 && /\d/.test(k)) oder.push(...nummern.map((f) => `${f}.ilike.${locker(k)}`))
    if (z) oder.push(...tel.map((f) => `${f}.ilike.${locker(z)}`))
    s = s.or(oder.join(','))
  }
  return s
}
export const kennzeichenOder = (t) => `kennzeichen.ilike.${locker(kern(t))},fin.ilike.%${kern(t)}%`
/** So viele grobe Treffer holen, damit nach dem genauen Prüfen genug übrig bleiben */
export const GROB = 200
