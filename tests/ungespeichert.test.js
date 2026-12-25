import test from 'node:test'
import assert from 'node:assert/strict'
import { alleVergessen, auflegen, gemerkt, merken, unterschiede } from '../src/lib/ungespeichert.js'
import { offlineScope, setOfflineScope } from '../src/lib/offline.js'
import { konflikte } from '../src/lib/aendern.js'

test('Ungespeichert: nur echte Änderungen, leer und fehlend ist dasselbe', () => {
  assert.deepEqual(unterschiede({ a: '', b: 5, c: 'x', d: [19, 7] }, { a: null, b: '5', c: 'y', d: [19, 7], e: null }), { c: { neu: 'x', alt: 'y' } })
})
test('Ungespeichert: überlebt den Seitenwechsel, aber nie für ein anderes Konto oder nach dem Abmelden', () => {
  setOfflineScope(offlineScope('https://x.supabase.co', 'anna'))
  merken('einstellungen', { ort: { neu: 'Rosenheim', alt: '' } })
  assert.equal(gemerkt('einstellungen').ort.neu, 'Rosenheim')
  setOfflineScope(offlineScope('https://x.supabase.co', 'bert')); assert.deepEqual(gemerkt('einstellungen'), {})
  setOfflineScope(offlineScope('https://x.supabase.co', 'anna')); alleVergessen(); assert.deepEqual(gemerkt('einstellungen'), {})
  merken('einstellungen', { ort: { neu: 'A', alt: 'B' } }); merken('einstellungen', {}); assert.deepEqual(gemerkt('einstellungen'), {})
})
test('Ungespeichert: hat inzwischen jemand anders dasselbe Feld geändert, wird das erkannt', () => {
  const { f, alt } = auflegen({ telefon: 'neu von anna', ort: 'X' }, { telefon: { neu: 'meins', alt: 'damals' } })
  assert.deepEqual(f, { telefon: 'meins', ort: 'X' })
  assert.deepEqual(konflikte(alt, { telefon: 'meins' }, { telefon: 'neu von anna', ort: 'X' }).map((k) => k.feld), ['telefon'])
})

test('Was inzwischen gespeichert ist, gilt beim Zurückkommen nicht mehr als angefangen', () => {
  const r = auflegen({ tage: 45, ort: 'A' }, { tage: { neu: '45', alt: 28 }, ort: { neu: 'B', alt: 'A' } })
  assert.deepEqual(unterschiede(r.f, r.alt), { ort: { neu: 'B', alt: 'A' } })
})
