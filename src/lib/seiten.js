/**
 * Supabase liefert je Abfrage höchstens 1000 Zeilen („Max rows“) und sagt nicht, dass etwas fehlt. Diese Schicht liegt unter allen
 * Abfragen der App: Ist eine Antwort abgeschnitten, wird sie in fester Reihenfolge seitenweise neu gelesen. Sehr lange Listen in
 * .in(…) werden aufgeteilt, weil der Server zu lange Adressen ablehnt.
 */

/** Eindeutige Spalten für die Reihenfolge, wo es kein „id“ gibt (geprüft in tests/seiten.test.js) */
export const REIHENFOLGE = {
  fahrzeuguebergabe: ['auftrag_id'], freigabe_vertrag: ['freigabe_id'], loeschfrist: ['art'], portal_foto_freigabe: ['foto_id'], zusatzangebot: ['punkt'],
  v_auftrag_zeit: ['auftrag_id'], v_bestellvorschlag: ['artikel_id'], v_bewertung_offen: ['rechnung_id'], v_erinnerungen: ['typ', 'kunde_id', 'fahrzeug_id', 'datum', 'bezug'],
  v_export_rechnungen: ['rechnungsnr', 'pos'], v_kooperation_laufend: ['auftragsnr', 'kategorie', 'partner'], v_kooperation_monat: ['monat', 'partner', 'kategorie'],
  v_mahnwesen: ['rechnung_id'], v_nachkalkulation: ['rechnung_id'], v_rechnung_versand_letzter: ['rechnung_id'], v_umsatz_monat: ['monat'],
}
const HOECHSTENS = 200                // Seiten; darüber stimmt etwas nicht
const ADRESSE = 4000                  // Zeichen
export const ZU_VIEL = 'Es konnten nicht alle Daten geladen werden. Die Anzeige wäre unvollständig, deshalb wird sie nicht gezeigt.'

/** Zahl der gelieferten Zeilen aus „0-999/*“ */
const geliefert = (antwort) => { const m = /^(\d+)-(\d+)\//.exec(antwort.headers.get('content-range') || ''); return m ? m[2] - m[1] + 1 : 0 }
const alsAntwort = (zeilen, vorlage) => {
  const headers = new Headers({ 'content-type': 'application/json' })
  const gesamt = (vorlage.headers.get('content-range') || '').split('/')[1] || '*'
  headers.set('content-range', zeilen.length ? `0-${zeilen.length - 1}/${gesamt}` : `*/${gesamt}`)
  return new Response(JSON.stringify(zeilen), { status: 200, headers })
}
const fehler = (message) => new Response(JSON.stringify({ message, code: 'SEITEN', details: null, hint: null }), { status: 500, headers: { 'content-type': 'application/json' } })

/** Filter „in.(…)“, der die Adresse sprengt: in handliche Teile zerlegen */
function teile(url) {
  if (url.href.length <= ADRESSE) return null
  const lang = [...url.searchParams].filter(([, v]) => v.startsWith('in.(')).sort((a, b) => b[1].length - a[1].length)[0]
  if (!lang) return null
  const [feld, wert] = lang
  const werte = [...new Set(wert.slice(4, -1).match(/"(?:[^"\\]|\\.)*"|[^,]+/g) || [])]
  const uebrig = [...url.searchParams].reduce((n, [k, v]) => n + (v === wert ? 0 : encodeURIComponent(k + v).length + 2), url.origin.length + url.pathname.length + feld.length + 20)
  const platz = Math.max(ADRESSE - uebrig, 500)
  const pakete = [[]]
  let laenge = 0
  for (const w of werte) {
    const l = encodeURIComponent(w).length + 3
    if (laenge + l > platz && pakete.at(-1).length) { pakete.push([]); laenge = 0 }
    pakete.at(-1).push(w); laenge += l
  }
  if (pakete.length < 2) return null
  // Mehrere Filter auf dieselbe Spalte: nur den langen ersetzen
  return pakete.map((p) => {
    const u = new URL(url); u.search = ''
    let ersetzt = false
    for (const [k, v] of url.searchParams) { const dieser = !ersetzt && k === feld && v === wert; if (dieser) ersetzt = true; u.searchParams.append(k, dieser ? `in.(${p.join(',')})` : v) }
    return u
  })
}

/** Nach dem Zusammensetzen der Teile die verlangte Reihenfolge wiederherstellen, soweit die Spalten mitgelesen wurden */
function sortieren(zeilen, order) {
  const regeln = (order || '').split(',').filter(Boolean).map((o) => { const [s, ...m] = o.split('.'); return { s, ab: m.includes('desc'), nullVorn: m.includes('nullsfirst') || (m.includes('desc') && !m.includes('nullslast')) } })
  if (!regeln.length || !zeilen.length || !regeln.every((r) => r.s in zeilen[0])) return zeilen
  return zeilen.sort((a, b) => {
    for (const { s, ab, nullVorn } of regeln) {
      const x = a[s], y = b[s]
      if (x === y) continue
      if (x == null || y == null) return (x == null) === nullVorn ? -1 : 1
      return (x < y ? -1 : 1) * (ab ? -1 : 1)
    }
    return 0
  })
}

async function lesen(basis, url, opt, tabelle) {
  const erste = await basis(url.href, opt)
  if (!erste.ok) return erste
  const seite = geliefert(erste)
  const limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : Infinity
  // Vollständig, wenn das verlangte Limit erreicht ist oder eine krumme Zahl kam („Max rows“ ist immer rund)
  if (!seite || seite % 100 || seite >= limit) return erste

  const schluessel = REIHENFOLGE[tabelle] || ['id']
  const start = Number(url.searchParams.get('offset') || 0)
  const da = (url.searchParams.get('order') || '').split(',').filter(Boolean)
  const order = [...da, ...schluessel.filter((s) => !da.some((o) => o.split('.')[0] === s)).map((s) => `${s}.asc`)].join(',')
  const alles = [], gesehen = new Set()
  for (let n = 0, gelesen = 0; ; n++) {
    if (n >= HOECHSTENS) return fehler(ZU_VIEL)
    const u = new URL(url), will = Math.min(seite, limit - gelesen)
    u.searchParams.set('order', order); u.searchParams.set('offset', start + gelesen); u.searchParams.set('limit', will)
    const r = await basis(u.href, opt)
    if (!r.ok) return r.status >= 500 || r.status === 401 || r.status === 403 ? r : fehler(ZU_VIEL)
    const zeilen = await r.json()
    // Kommt währenddessen etwas dazu, rutscht eine Zeile auf die nächste Seite: nicht doppelt zählen
    for (const z of zeilen) { if (z.id != null) { if (gesehen.has(z.id)) continue; gesehen.add(z.id) } alles.push(z) }
    gelesen += zeilen.length
    if (zeilen.length < will || gelesen >= limit) return alsAntwort(alles, erste)
  }
}

export const mitSeiten = (basis) => async (ziel, opt) => {
  const adresse = typeof ziel === 'string' ? ziel : ziel instanceof URL ? ziel.href : ziel?.url || ''
  const tabelle = /\/rest\/v1\/([a-z_0-9]+)\?/.exec(adresse)?.[1]
  if (!tabelle || (opt?.method || 'GET') !== 'GET' || (new Headers(opt?.headers).get('accept') || '').includes('vnd.pgrst.object')) return basis(ziel, opt)
  const url = new URL(adresse), pakete = teile(url)
  if (!pakete) return lesen(basis, url, opt, tabelle)
  const alles = []
  let letzte
  for (const u of pakete) {
    letzte = await lesen(basis, u, opt, tabelle)
    if (!letzte.ok) return letzte
    alles.push(...await letzte.json())
  }
  const limit = Number(url.searchParams.get('limit') || Infinity)
  return alsAntwort(sortieren(alles, url.searchParams.get('order')).slice(0, limit), new Response(null))
}
