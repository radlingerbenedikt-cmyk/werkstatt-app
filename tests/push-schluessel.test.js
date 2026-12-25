import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createECDH } from 'node:crypto'
import { mitOeffentlichem, schluesselpaar } from '../scripts/push-schluessel.mjs'

test('Push-Schlüssel: gültiges Paar, .env.local behält alles andere', () => {
  for (let i = 0; i < 20; i++) {
    const p = schluesselpaar(), e = createECDH('prime256v1'); e.setPrivateKey(Buffer.from(p.privat, 'base64url'))
    assert.equal(e.getPublicKey().toString('base64url'), p.oeffentlich)
    assert.match(p.oeffentlich, /^B[\w-]{86}$/); assert.match(p.privat, /^[\w-]{43}$/)
  }
  assert.equal(mitOeffentlichem('A=1\nVITE_VAPID_PUBLIC_KEY=alt\nB=2\n', 'neu'), 'A=1\nVITE_VAPID_PUBLIC_KEY=neu\nB=2\n')
  assert.equal(mitOeffentlichem('A=1', 'neu'), 'A=1\nVITE_VAPID_PUBLIC_KEY=neu\n')
})
