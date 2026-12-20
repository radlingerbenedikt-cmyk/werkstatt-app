// Live-Prüfung eines echten Supabase-Projekts von außen – nur mit dem öffentlichen Schlüssel,
// nur lesend, legt nichts an. Prüft, ob die Schutzmaßnahmen dort wirklich greifen.
// Aufruf: npm run check:live                     (liest .env.local)
//         npm run check:live -- https://app.example.de   (prüft zusätzlich die Webseite)
import fs from 'node:fs'

const SENSIBEL = ['firma', 'kunde', 'fahrzeug', 'auftrag', 'rechnung', 'bankumsatz', 'audit_log', 'nachricht', 'mitarbeiter_zugang', 'v_offene_posten', 'v_export_rechnungen']
const NULL_UUID = '00000000-0000-0000-0000-000000000000'

/** @returns {Promise<{ pruefung: string, ok: boolean, info: string }[]>} */
export async function livePruefung({ url, key, appUrl = null, fetchFn = fetch }) {
  const erg = []
  const merke = (pruefung, ok, info = '') => erg.push({ pruefung, ok, info })
  const h = { apikey: key, Authorization: `Bearer ${key}` }
  const holen = async (pfad, opt = {}) => {
    try { return await fetchFn(url + pfad, { ...opt, headers: { ...h, ...(opt.headers || {}) } }) } catch (e) { return { status: 0, fehler: e.message, json: async () => null, text: async () => '' } }
  }

  // Anmeldung
  const s = await holen('/auth/v1/settings')
  const cfg = s.status === 200 ? await s.json() : null
  merke('Selbstregistrierung aus', cfg?.disable_signup === true, cfg ? '' : `Einstellungen nicht lesbar (HTTP ${s.status})`)
  merke('Anonyme Anmeldung aus', cfg ? cfg.external?.anonymous_users !== true : false)

  // Öffentlicher Schlüssel kommt an keine Tabelle/Ansicht
  const offen = []
  for (const t of SENSIBEL) {
    const r = await holen(`/rest/v1/${t}?select=*&limit=1`)
    if (r.status === 200) offen.push(t)
  }
  merke('Ohne Anmeldung keine Tabellen lesbar', offen.length === 0, offen.length ? `lesbar: ${offen.join(', ')}` : `${SENSIBEL.length} geprüft`)

  // Interne Funktionen gesperrt, öffentliche erreichbar
  const rpc = (f, body = {}) => holen(`/rest/v1/rpc/${f}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const intern = []
  for (const [f, body] of [['zugang_liste', {}], ['rechnung_festschreiben', { p_rechnung: NULL_UUID }], ['zugang_setzen', { p_user: NULL_UUID, p_frei: true }]]) {
    const r = await rpc(f, body)
    if (r.status < 400) intern.push(f)
  }
  merke('Interne Funktionen ohne Anmeldung gesperrt', intern.length === 0, intern.join(', '))
  const portal = await rpc('portal_lesen', { p_token: NULL_UUID })
  merke('Kundenportal ohne Anmeldung erreichbar', portal.status === 200, `HTTP ${portal.status}`)

  // Gefälschtes Token
  const falsch = 'eyJhbGciOiJIUzI1NiJ9.' + Buffer.from(JSON.stringify({ role: 'service_role', sub: NULL_UUID, exp: 4102444800 })).toString('base64url') + '.ungueltig'
  const f = await holen('/rest/v1/kunde?select=*&limit=1', { headers: { Authorization: `Bearer ${falsch}` } })
  merke('Gefälschtes Token abgewiesen', f.status === 401 || f.status === 403, `HTTP ${f.status}`)

  // Belege nicht öffentlich
  const b = await holen('/storage/v1/object/public/belege/rechnungen/test.pdf')
  merke('Belegablage nicht öffentlich', b.status >= 400, `HTTP ${b.status}`)

  // Edge Functions (nur wenn hochgeladen)
  for (const fn of ['mail-senden', 'lieferschein-lesen']) {
    const r = await holen(`/functions/v1/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    if (r.status === 404) merke(`Edge Function ${fn}`, true, 'nicht hochgeladen – übersprungen')
    else merke(`Edge Function ${fn} nur angemeldet`, r.status === 401 || r.status === 403, `HTTP ${r.status}`)
  }

  // Webseite
  if (appUrl) {
    let r
    try { r = await fetchFn(appUrl, { method: 'GET' }) } catch (e) { r = null }
    const kopf = (n) => r?.headers?.get?.(n) || ''
    merke('Webseite erreichbar', r?.status === 200, r ? `HTTP ${r.status}` : 'nicht erreichbar')
    if (r) {
      const csp = kopf('content-security-policy')
      merke('Webseite: Content-Security-Policy', csp.includes("default-src 'self'") && csp.includes(new URL(url).host), csp ? '' : 'Header fehlt – Hosting übernimmt _headers nicht')
      merke('Webseite: Schutz gegen Einbetten', kopf('x-frame-options') === 'DENY' || csp.includes("frame-ancestors 'none'"))
      merke('Webseite: HTTPS', appUrl.startsWith('https://') || /^http:\/\/localhost/.test(appUrl))
    }
  }
  return erg
}

export function envLesen(datei = '.env.local') {
  const w = {}
  if (!fs.existsSync(datei)) return w
  for (const z of fs.readFileSync(datei, 'utf8').split('\n')) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(z)
    if (m) w[m[1]] = m[2]
  }
  return w
}

if (process.argv[1]?.endsWith('live-pruefung.mjs')) {
  const env = { ...envLesen(), ...process.env }
  const url = env.VITE_SUPABASE_URL, key = env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) { console.error('VITE_SUPABASE_URL und VITE_SUPABASE_ANON_KEY fehlen (.env.local)'); process.exit(2) }
  if (/^sb_secret_/.test(key)) { console.error('Das ist ein geheimer Schlüssel – bitte den öffentlichen (publishable/anon) verwenden.'); process.exit(2) }
  console.log(`Prüfe ${url}${process.argv[2] ? ' und ' + process.argv[2] : ''} …\n`)
  const erg = await livePruefung({ url, key, appUrl: process.argv[2] || null })
  for (const e of erg) console.log(`${e.ok ? 'OK    ' : 'FEHLER'}  ${e.pruefung}${e.info ? '  (' + e.info + ')' : ''}`)
  const fehler = erg.filter((e) => !e.ok).length
  console.log(`\n${fehler ? fehler + ' Fehler' : 'Alles in Ordnung'}`)
  process.exit(fehler ? 1 : 0)
}
