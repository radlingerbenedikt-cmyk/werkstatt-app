import test from 'node:test'
import assert from 'node:assert/strict'
import { livePruefung } from '../scripts/live-pruefung.mjs'

// Nachgebautes Supabase: sicher konfiguriert, einzelne Lücken lassen sich einschalten
function supabase(luecken = {}) {
  return async (u, opt = {}) => {
    const p = new URL(u).pathname
    const antwort = (status, body = null, headers = {}) => ({ status, json: async () => body, headers: { get: (n) => headers[n] ?? null } })
    if (p === '/auth/v1/settings') return antwort(200, { disable_signup: !luecken.registrierung, external: { anonymous_users: false } })
    if (p.startsWith('/rest/v1/rpc/portal_lesen')) return antwort(200, null)
    if (p.startsWith('/rest/v1/rpc/')) return antwort(luecken.rpc ? 200 : 401)
    if (p === '/rest/v1/kunde' && String(opt.headers?.Authorization).includes('ungueltig')) return antwort(luecken.token ? 200 : 401)
    if (p.startsWith('/rest/v1/')) return antwort(luecken.tabelle && p.endsWith('/kunde') ? 200 : 401)
    if (p.startsWith('/storage/')) return antwort(luecken.speicher ? 200 : 400)
    if (p.startsWith('/functions/')) return antwort(luecken.funktion ? 200 : 401)
    if (u.startsWith('https://app.')) return antwort(200, null, luecken.header ? {} : { 'content-security-policy': "default-src 'self'; connect-src https://p.supabase.co", 'x-frame-options': 'DENY' })
    return antwort(404)
  }
}
const pruefe = (l) => livePruefung({ url: 'https://p.supabase.co', key: 'sb_publishable_x', appUrl: 'https://app.example.de', fetchFn: supabase(l) })
const fehler = async (l) => (await pruefe(l)).filter((e) => !e.ok).map((e) => e.pruefung)

test('Sicheres Projekt: keine Fehler', async () => assert.deepEqual(await fehler({}), []))

test('Jede Lücke wird gemeldet', async () => {
  assert.deepEqual(await fehler({ registrierung: true }), ['Selbstregistrierung aus'])
  assert.deepEqual(await fehler({ tabelle: true }), ['Ohne Anmeldung keine Tabellen lesbar'])
  assert.deepEqual(await fehler({ rpc: true }), ['Interne Funktionen ohne Anmeldung gesperrt'])
  assert.deepEqual(await fehler({ token: true }), ['Gefälschtes Token abgewiesen'])
  assert.deepEqual(await fehler({ speicher: true }), ['Belegablage nicht öffentlich'])
  assert.deepEqual(await fehler({ funktion: true }), ['Edge Function mail-senden nur angemeldet', 'Edge Function lieferschein-lesen nur angemeldet'])
  assert.deepEqual(await fehler({ header: true }), ['Webseite: Content-Security-Policy', 'Webseite: Schutz gegen Einbetten'])
})

test('Nicht erreichbar zählt als Fehler, nicht als bestanden', async () => {
  const erg = await livePruefung({ url: 'https://p.supabase.co', key: 'k', fetchFn: async () => { throw new Error('offline') } })
  assert.ok(erg.some((e) => e.pruefung === 'Selbstregistrierung aus' && !e.ok))
  assert.ok(erg.some((e) => e.pruefung === 'Kundenportal ohne Anmeldung erreichbar' && !e.ok))
})
