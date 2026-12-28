import test from 'node:test'
import assert from 'node:assert/strict'
import { pruefeZugriff } from '../supabase/functions/_shared/zugriff.js'

const nutzerAusToken = async (t) => (t === 'nutzer-jwt' ? { id: 'u1' } : null)

test('Angemeldeter Nutzer darf', async () => {
  assert.deepEqual(await pruefeZugriff('Bearer nutzer-jwt', { nutzerAusToken }), { ok: true, art: 'nutzer', nutzer: 'u1' })
})

test('Öffentlicher anon-Schlüssel wird abgewiesen', async () => {
  const z = await pruefeZugriff('Bearer anon-jwt', { nutzerAusToken, serviceKeys: ['geheim'], service: true })
  assert.equal(z.ok, false)
})

test('Ohne Header oder mit kaputtem Header abgewiesen', async () => {
  for (const h of [null, '', 'Basic abc', 'Bearer', 'Bearer a b']) assert.equal((await pruefeZugriff(h, { nutzerAusToken })).ok, false, String(h))
})

test('Service-Schlüssel nur, wenn die Funktion das erlaubt', async () => {
  assert.equal((await pruefeZugriff('Bearer geheim', { nutzerAusToken, serviceKeys: ['geheim'], service: true })).art, 'service')
  assert.equal((await pruefeZugriff('Bearer geheim', { nutzerAusToken, serviceKeys: ['geheim'] })).ok, false)
  assert.equal((await pruefeZugriff('Bearer geheim-x', { nutzerAusToken, serviceKeys: ['geheim'], service: true })).ok, false)
})

test('Fehler bei der Nutzerprüfung führt zur Abweisung', async () => {
  const z = await pruefeZugriff('Bearer x', { nutzerAusToken: async () => { throw new Error('Netz') } })
  assert.equal(z.ok, false)
})

test('Alle Edge Functions außer der stillgelegten prüfen den Zugriff', async () => {
  const fs = await import('node:fs')
  for (const f of ['mail-senden', 'lieferschein-lesen', 'postfach-abrufen', 'push-senden', 'kalender-abrufen', 'termin-erinnern']) {
    const src = fs.readFileSync(`supabase/functions/${f}/index.ts`, 'utf8')
    assert.match(src, /await nurAngemeldet\(req/, f)
  }
})

import { pruefeSchluessel, gleich, MIN_SCHLUESSEL } from '../supabase/functions/_shared/zugriff.js'
test('Sicherungs-Schlüssel: richtig, falsch, fehlend, zu kurz', () => {
  const secret = 'a'.repeat(MIN_SCHLUESSEL)
  assert.deepEqual(pruefeSchluessel(secret, secret), { ok: true })
  assert.equal(pruefeSchluessel('b'.repeat(MIN_SCHLUESSEL), secret).status, 401)
  assert.equal(pruefeSchluessel(secret.slice(1), secret).status, 401)
  assert.equal(pruefeSchluessel(null, secret).status, 401)
  assert.equal(pruefeSchluessel('kurz', 'kurz').status, 503, 'zu kurzes Secret sperrt')
  assert.equal(pruefeSchluessel('', undefined).status, 503)
  assert.equal(gleich('abc', 'abc'), true)
  assert.equal(gleich('abc', 'abd'), false)
})

test('Nur freigeschaltete Konten (054); vor 054 unverändert; Service-Schlüssel unberührt', async () => {
  const nutzerAusToken = async (t) => (t === 'gueltig' ? { id: 'u1' } : null)
  const mit = (frei) => ({ nutzerAusToken, freigeschaltet: async () => frei, serviceKeys: ['svc'], service: true })
  assert.equal((await pruefeZugriff('Bearer gueltig', mit(true))).ok, true)
  const nein = await pruefeZugriff('Bearer gueltig', mit(false))
  assert.deepEqual([nein.ok, nein.status], [false, 403])
  assert.equal((await pruefeZugriff('Bearer gueltig', mit(null))).ok, true, 'null = 054 fehlt noch')
  const kaputt = await pruefeZugriff('Bearer gueltig', { nutzerAusToken, freigeschaltet: async () => { throw new Error('Netz') } })
  assert.equal(kaputt.ok, false, 'Fehler bei der Prüfung sperrt')
  assert.equal((await pruefeZugriff('Bearer svc', mit(false))).art, 'service')
  assert.equal((await pruefeZugriff('Bearer falsch', mit(true))).status, 401)
})
