import test from 'node:test'
import assert from 'node:assert/strict'
import { bestaetigungAnmelden, mitBestaetigung, sitzungsId } from '../src/lib/anmeldung.js'
import { alsUtc, geraetName } from '../src/lib/zugang.js'
import { pruefeZugriff } from '../supabase/functions/_shared/zugriff.js'
import { ladenMitSupabase } from '../supabase/functions/datensicherung/kern.js'

const abgelehnt = (hint) => new Response(JSON.stringify({ code: '42501', hint }), { status: 403 })
const server = () => { const s = { rufe: [] }; s.f = async (u, o) => { const t = new Headers(o.headers).get('Authorization'); s.rufe.push([t, o.body]); return t === 'Bearer neu' ? new Response('"ok"') : abgelehnt('ANMELDUNG_ERNEUERN') }; return s }
const anfrage = { method: 'POST', headers: { Authorization: 'Bearer alt', apikey: 'x' }, body: '{"a":1}' }

test('Heikle Aktion: nach Bestätigung wird dieselbe Anfrage mit neuer Anmeldung wiederholt', async () => {
  const s = server(); const ab = bestaetigungAnmelden(async () => true)
  const r = await mitBestaetigung(s.f, async () => 'neu')('/x', anfrage)
  assert.equal(await r.json(), 'ok')
  assert.deepEqual(s.rufe, [['Bearer alt', '{"a":1}'], ['Bearer neu', '{"a":1}']])
  ab()
})
test('Abgebrochen oder kein Dialog: keine Wiederholung, Fehler bleibt lesbar', async () => {
  for (const antwort of [false, null]) {
    const s = server(); const ab = antwort === null ? () => {} : bestaetigungAnmelden(async () => antwort)
    const r = await mitBestaetigung(s.f, async () => 'neu')('/x', anfrage)
    assert.equal(r.status, 403); assert.equal((await r.json()).hint, 'ANMELDUNG_ERNEUERN'); assert.equal(s.rufe.length, 1)
    ab()
  }
})
test('Andere Ablehnungen fragen nicht nach; gleichzeitige Anfragen teilen sich eine Rückfrage', async () => {
  let n = 0
  const ab = bestaetigungAnmelden(async () => { n++; await new Promise((r) => setTimeout(r, 5)); return true })
  assert.equal((await mitBestaetigung(async () => abgelehnt(null), async () => 'neu')('/x', anfrage)).status, 403)
  assert.equal(n, 0)
  const f = mitBestaetigung(server().f, async () => 'neu')
  await Promise.all([f('/x', anfrage), f('/y', anfrage)])
  assert.equal(n, 1)
  ab()
})
test('Sitzungskennung, Gerätename, Zeitzone', () => {
  assert.equal(sitzungsId(`a.${Buffer.from('{"session_id":"s1"}').toString('base64url')}.c`), 's1')
  assert.equal(sitzungsId('kaputt'), null)
  assert.equal(geraetName('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/150.0 Safari/537.36 Edg/150.0'), 'Edge auf Windows')
  assert.equal(geraetName('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Version/26.0 Mobile Safari/604.1'), 'Safari auf iPhone')
  assert.equal(geraetName(null), 'Unbekanntes Gerät')
  assert.equal(alsUtc('2026-12-22T10:00:00.1'), '2026-12-22T10:00:00.1Z')
  assert.equal(alsUtc('2026-12-22T10:00:00+00:00'), '2026-12-22T10:00:00+00:00')
})
test('Obergrenze: 429, bei Störung gesperrt, vor 069 und für den Dienst ohne Wirkung', async () => {
  const mit = (verbrauch, t = 'jwt') => pruefeZugriff(`Bearer ${t}`, { nutzerAusToken: async () => ({ id: 'u' }), freigeschaltet: async () => true, verbrauch, service: true, serviceKeys: ['svc'] })
  assert.equal((await mit(async () => true)).ok, true)
  assert.equal((await mit(async () => false)).status, 429)
  assert.equal((await mit(async () => null)).ok, true)
  assert.equal((await mit(async () => { throw new Error('x') })).status, 503)
  assert.equal((await mit(async () => false, 'svc')).ok, true)
})
test('Sicherung: gesperrte Tabellen kommen über den Chef-Weg, andere Fehler brechen ab', async () => {
  const sb = (code) => ({ from: () => ({ select: () => ({ order() { return this }, range: async () => ({ data: null, error: { code, message: 'nein' } }) }) }), rpc: async (n, a) => ({ data: [{ n, t: a.p_tabelle }], error: null }) })
  assert.deepEqual(await ladenMitSupabase(sb('42501'))('sicherheit'), [{ n: 'sicherung_geschuetzt', t: 'sicherheit' }])
  await assert.rejects(ladenMitSupabase(sb('57014'))('kunde'), /kunde: nein/)
})
