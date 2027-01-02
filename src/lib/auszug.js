/**
 * Kontoauszüge als MT940 (.sta) und als PDF. Beide nennen Anfangs- und Endstand: Nur wenn alle gelesenen Umsätze
 * auf den Cent vom einen zum anderen führen, wird etwas übernommen. Sonst nichts, denn Bankdaten sind später nicht löschbar.
 */
const cent = (n) => Math.round(n * 100)
const deZahl = (s) => Number(String(s).replace(/[.\s]/g, '').replace(',', '.'))
const gibtEs = (iso) => new Date(iso + 'T00:00:00Z').toJSON?.()?.slice(0, 10) === iso
const tagIso = (j, m, t) => { const iso = `${j}-${String(m).padStart(2, '0')}-${String(t).padStart(2, '0')}`; return !Number.isNaN(Date.parse(iso)) && gibtEs(iso) ? iso : null }
const euro = (c) => (c / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/* ---------- MT940 ---------- */
export const istMt940 = (text) => /^:20:/m.test(text) && /^:6[01][FM]?:/m.test(text)

/** Feld 86: ?20–?29 und ?60–?63 Verwendungszweck, ?31 IBAN, ?32/?33 Name. Darin SVWZ+ der Zweck und EREF+ die Referenz */
export function feld86(roh) {
  const s = roh.replace(/\r?\n/g, '')
  const teile = [...s.matchAll(/\?(\d\d)([^?]*)/g)].map((m) => [Number(m[1]), m[2]])
  if (!teile.length) return { gegenpartei: null, gegenpartei_iban: null, verwendungszweck: s.trim() || null, referenz: null }
  const von = (f) => teile.filter(([n]) => f(n)).map(([, t]) => t).join('')
  const zweck = von((n) => (n >= 20 && n <= 29) || (n >= 60 && n <= 63)), marken = {}
  const stuecke = zweck.split(/(EREF|KREF|MREF|CRED|DEBT|SVWZ|ABWA|ABWE|PURP|BIC|IBAN)\+/)
  for (let i = 1; i < stuecke.length; i += 2) marken[stuecke[i]] = stuecke[i + 1].trim()
  const ref = marken.EREF
  return { gegenpartei: von((n) => n === 32 || n === 33).trim() || null, gegenpartei_iban: von((n) => n === 31).replace(/\s/g, '') || marken.IBAN || null,
    verwendungszweck: marken.SVWZ || (stuecke.length > 1 ? stuecke[0].trim() : zweck.trim()) || von((n) => n === 0).trim() || null, referenz: ref && !/^not ?provided$/i.test(ref) ? ref : null }
}

export function parseMt940(text) {
  const felder = []
  for (const z of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = z.match(/^:(\d\d[A-Z]?):(.*)$/)
    if (m) felder.push([m[1], m[2]])
    else if (z === '-' || /^-?\}/.test(z) || /^\{/.test(z)) felder.push(['', ''])
    else if (felder.length && z) felder.at(-1)[1] += '\n' + z
  }
  const umsaetze = []; let soll = null, akt = null, waehrung = 'EUR'
  const saldo = (s) => { const m = s.match(/^([CD])(\d{6})([A-Z]{3})([\d,]+)/); if (!m) throw new Error('MT940: Der Kontostand ist nicht lesbar. Es wurde nichts eingelesen.'); waehrung = m[3]; return cent(deZahl(m[4])) * (m[1] === 'D' ? -1 : 1) }
  for (const [tag, wert] of felder) {
    if (tag === '60F' || tag === '60M') { soll = saldo(wert); akt = null }
    else if (tag === '61') {
      const m = wert.match(/^(\d{2})(\d{2})(\d{2})(\d{4})?(R?[CD])[A-Z]?(\d+,\d{0,2})/)
      const valuta = m && tagIso(2000 + Number(m[1]), m[2], m[3]), betrag = m ? cent(deZahl(m[6])) * (['D', 'RC'].includes(m[5]) ? -1 : 1) : NaN
      let buchung = valuta
      if (m?.[4] && valuta) {   // Buchungstag hat kein Jahr: das nächstliegende nehmen
        const j = Number(valuta.slice(0, 4)), l = [j - 1, j, j + 1].map((x) => tagIso(x, m[4].slice(0, 2), m[4].slice(2))).filter(Boolean)
        buchung = l.sort((a, b) => Math.abs(Date.parse(a) - Date.parse(valuta)) - Math.abs(Date.parse(b) - Date.parse(valuta)))[0]
      }
      if (!buchung || !Number.isFinite(betrag)) throw new Error(`MT940: Umsatz ${umsaetze.length + 1} ist nicht lesbar. Damit kein Geldeingang fehlt, wurde nichts eingelesen.`)
      if (soll != null) soll += betrag
      akt = betrag ? { buchungsdatum: buchung, valuta, betrag: betrag / 100, waehrung, gegenpartei: null, gegenpartei_iban: null, verwendungszweck: null, referenz: null } : null
      if (akt) umsaetze.push(akt)
    } else if (tag === '86' && akt) { Object.assign(akt, feld86(wert)); akt = null }
    else if (tag === '62F' || tag === '62M') {
      const ist = saldo(wert)
      if (soll != null && soll !== ist) throw new Error(`MT940: Die Umsätze ergeben ${euro(soll)}, der Auszug nennt ${euro(ist)}. Die Datei ist unvollständig, es wurde nichts eingelesen.`)
      akt = null; soll = null
    }
  }
  if (!umsaetze.length) throw new Error('In der MT940-Datei stehen keine Umsätze.')
  return umsaetze
}

/* ---------- PDF ---------- */
const STAND = /(alter|neuer|anfangs|end|schluss|letzter|aktueller)[- ]?(konto)?(saldo|stand)|(konto)?(saldo|stand) (alt|neu)\b|kontostand (am|vom|per)/i
const BETRAG = /(?:^|\s)([+-]?)\s?(\d{1,3}(?:\.\d{3})+|\d+),(\d{2})\s*(?:€|EUR)?\s*([+-]|[SH])?\s*(?:€|EUR)?$/
const DATUM = /^(\d{2})\.(\d{2})\.(\d{4}|\d{2}(?!\d))?\s*/
const betragAus = (z) => {
  const m = z.match(BETRAG); if (!m) return null
  return { wert: (Number(m[2].replace(/\./g, '')) * 100 + Number(m[3])) * (m[1] === '-' || ['-', 'S'].includes(m[4]) ? -1 : 1), text: z.slice(0, m.index).trim() }
}
const ABBRUCH = 'Gelesen wurde nichts. Bitte im Online-Banking den Auszug als CAMT (XML), CSV oder MT940 herunterladen.'

/** seiten: [[Zeile, …], …] → Umsätze, geprüft gegen alten und neuen Kontostand */
export function parsePdfZeilen(seiten) {
  const staende = []
  for (const s of seiten) for (const z of s) if (STAND.test(z)) {
    const b = betragAus(z), d = [...z.matchAll(/(\d{2})\.(\d{2})\.(\d{4}|\d{2})\b/g)].at(-1)
    if (b) staende.push({ wert: b.wert, jahr: d && Number(d[3].length === 2 ? '20' + d[3] : d[3]), monat: d && Number(d[2]) })
  }
  if (staende.length < 2) throw new Error(`In diesem PDF stehen kein alter und neuer Kontostand, die App kann also nicht nachrechnen. ${ABBRUCH}`)
  const alt = staende[0], neu = staende.at(-1), zeit = [neu, alt].find((x) => x.jahr)
  const umsaetze = []; let akt = null
  for (const seite of seiten) {
    akt = null   // Kopf- und Fußzeilen gehören zu keinem Umsatz
    for (const z of seite) {
      if (STAND.test(z) || /^(übertrag|zwischensaldo|summe)/i.test(z)) { akt = null; continue }
      const d = z.match(DATUM), b = d && betragAus(z)
      if (d && b) {
        const rest = z.slice(d[0].length), v = rest.match(DATUM), monat = Number(d[2])
        const jahr = d[3] ? Number(d[3].length === 2 ? '20' + d[3] : d[3]) : zeit && (monat > zeit.monat ? zeit.jahr - 1 : zeit.jahr), datum = jahr && tagIso(jahr, d[2], d[1])
        if (!datum) throw new Error(`Umsatz ${umsaetze.length + 1}: Das Datum ist nicht lesbar. ${ABBRUCH}`)
        akt = { buchungsdatum: datum, cent: b.wert, art: (betragAus(rest)?.text || '').replace(v ? v[0] : '', '').trim(), zeilen: [] }
        if (b.wert) umsaetze.push(akt)
      } else if (akt && akt.zeilen.length < 10 && z.trim()) akt.zeilen.push(z.replace(DATUM, '').trim())
    }
  }
  const ist = umsaetze.reduce((s, u) => s + u.cent, alt.wert)
  if (!umsaetze.length || ist !== neu.wert) throw new Error(`Dieses PDF lässt sich nicht sicher lesen: Die gefundenen Umsätze ergeben ${euro(ist)}, der Auszug nennt ${euro(neu.wert)}. ${ABBRUCH}`)
  return umsaetze.map((u) => ({ buchungsdatum: u.buchungsdatum, valuta: null, betrag: u.cent / 100, waehrung: 'EUR', gegenpartei: u.zeilen[0]?.slice(0, 120) || u.art || null, gegenpartei_iban: null,
    verwendungszweck: [u.art, ...u.zeilen.slice(1)].filter(Boolean).join(' ').slice(0, 500) || null, referenz: null }))
}

/** Textstücke einer Seite → Zeilen von oben nach unten */
export function zeilenAusStuecken(stuecke) {
  const zeilen = []
  for (const s of [...stuecke].filter((x) => x.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5])) {
    const y = s.transform[5], z = zeilen.at(-1)
    if (z && Math.abs(z.y - y) < 2.5) z.l.push(s); else zeilen.push({ y, l: [s] })
  }
  return zeilen.map(({ l }) => l.sort((a, b) => a.transform[4] - b.transform[4]).reduce((t, s, i) => {
    const v = l[i - 1], luecke = v ? s.transform[4] - (v.transform[4] + (v.width || 0)) : 0
    return t + (i && luecke > 0.8 ? ' ' : '') + s.str
  }, '').replace(/\s+/g, ' ').trim())
}

export async function pdfAuszug(bytes) {
  const pdfjs = await import('pdfjs-dist')
  const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  let doc
  try { doc = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise } catch (e) {
    throw new Error(e?.name === 'PasswordException' ? 'Das PDF ist mit einem Passwort geschützt. Bitte ohne Passwort speichern und noch einmal wählen.' : 'Das PDF ist beschädigt oder unvollständig. Bitte noch einmal herunterladen.', { cause: e })
  }
  const seiten = []
  for (let i = 1; i <= doc.numPages; i++) seiten.push(zeilenAusStuecken((await (await doc.getPage(i)).getTextContent()).items))
  if (!seiten.flat().length) throw new Error(`Das PDF ist ein Bild ohne Text, zum Beispiel ein Scan. ${ABBRUCH}`)
  return parsePdfZeilen(seiten)
}

/* ---------- Dieselben Umsätze aus einer anderen Datei ---------- */
/**
 * CAMT, CSV und PDF beschreiben denselben Umsatz verschieden. Gleicher Tag und gleicher Betrag wie ein schon gespeicherter,
 * den diese Datei nicht selbst enthält: wahrscheinlich doppelt. → { neu, doppelt }
 */
export function doppelteTrennen(umsaetze, vorhanden) {
  const eigene = new Set(umsaetze.map((u) => u.import_hash)), da = new Set(vorhanden.map((v) => v.import_hash)), frei = new Map()
  const key = (u) => `${u.buchungsdatum}|${cent(Number(u.betrag))}`
  for (const v of vorhanden) if (!eigene.has(v.import_hash)) frei.set(key(v), (frei.get(key(v)) || 0) + 1)
  const neu = [], doppelt = []
  for (const u of umsaetze) {
    if (da.has(u.import_hash)) continue
    const k = key(u), n = frei.get(k) || 0
    if (n) { frei.set(k, n - 1); doppelt.push(u) } else neu.push(u)
  }
  return { neu, doppelt }
}
