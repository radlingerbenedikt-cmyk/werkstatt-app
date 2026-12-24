import test from 'node:test'
import assert from 'node:assert/strict'
import { gemeinsam } from '../src/lib/gemeinsam.js'

test('Gleichzeitig: eine Anfrage, jeder bekommt seine eigene Kopie', async () => {
  let n = 0
  const holen = async () => { n++; return [{ wert: 1 }] }
  const [a, b] = await Promise.all([gemeinsam('x', holen), gemeinsam('x', holen)])
  assert.equal(n, 1); a[0].wert = 99
  assert.equal(b[0].wert, 1)
})
test('Danach wird frisch gefragt, verschiedene Schlüssel stören sich nicht', async () => {
  let n = 0
  const holen = async () => ++n
  assert.equal(await gemeinsam('y', holen), 1); assert.equal(await gemeinsam('y', holen), 2)
  assert.deepEqual(await Promise.all([gemeinsam('y', async () => 'a'), gemeinsam('z', async () => 'b')]), ['a', 'b'])
})
test('Ein Fehler erreicht alle und bleibt nicht hängen', async () => {
  const kaputt = async () => { throw new Error('weg') }
  const l = await Promise.allSettled([gemeinsam('f', kaputt), gemeinsam('f', kaputt)])
  assert.deepEqual(l.map((x) => x.reason?.message), ['weg', 'weg'])
  assert.equal(await gemeinsam('f', async () => 'gut'), 'gut')
})
