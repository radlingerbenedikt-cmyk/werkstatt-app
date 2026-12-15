import test from 'node:test'
import assert from 'node:assert/strict'
import { authRisiken } from '../src/lib/sicherheitscheck.js'

const antwort = (json, ok = true) => async (u, o) => {
  assert.equal(u, 'https://abc.supabase.co/auth/v1/settings')
  assert.equal(o.headers.apikey, 'k')
  return { ok, json: async () => json }
}

test('Sicher eingestellt: keine Probleme', async () => {
  assert.deepEqual(await authRisiken('https://abc.supabase.co/', 'k', antwort({ disable_signup: true, external: { anonymous_users: false } })), [])
})

test('Offene Registrierung wird gemeldet', async () => {
  const p = await authRisiken('https://abc.supabase.co', 'k', antwort({ disable_signup: false, external: {} }))
  assert.equal(p.length, 1)
  assert.match(p[0], /Selbstregistrierung/)
})

test('Fehlende Angabe gilt als offen', async () => {
  assert.equal((await authRisiken('https://abc.supabase.co', 'k', antwort({}))).length, 1)
})

test('Anonyme Anmeldung wird gemeldet', async () => {
  const p = await authRisiken('https://abc.supabase.co', 'k', antwort({ disable_signup: true, external: { anonymous_users: true } }))
  assert.match(p[0], /Anonyme Anmeldung/)
})

test('Nicht erreichbar oder Fehler: null statt falscher Entwarnung', async () => {
  assert.equal(await authRisiken('https://abc.supabase.co', 'k', antwort({}, false)), null)
  assert.equal(await authRisiken('https://abc.supabase.co', 'k', async () => { throw new Error('offline') }), null)
  assert.equal(await authRisiken('', 'k'), null)
})
