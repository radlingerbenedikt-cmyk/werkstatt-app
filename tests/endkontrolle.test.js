import { test } from 'node:test'
import assert from 'node:assert/strict'
import { kontrolleText, pruefen, punkteLesen, zuPruefen } from '../src/lib/endkontrolle.js'

test('Endkontrolle: Liste, wann gefragt wird, Ergebnis', async () => {
  assert.deepEqual(punkteLesen(' a \n\nb\na\n' + 'x'.repeat(300)), ['a', 'b', 'x'.repeat(95)]); assert.equal(punkteLesen(Array.from({ length: 30 }, (_, i) => i).join('\n')).length, 20)
  const auto = { fahrzeug_id: 'f' }, firma = { endkontrolle: ['Probefahrt', 'Drehmoment'] }
  assert.deepEqual(zuPruefen(firma, {}), []); assert.deepEqual(zuPruefen({}, auto), []); assert.deepEqual(zuPruefen(null, auto), []); assert.deepEqual(zuPruefen({ endkontrolle: [] }, auto), []); assert.equal(zuPruefen(firma, auto).length, 2)
  let gefragt = 0; const dialog = (r) => ({ kontrolle: async () => { gefragt++; return r } })
  assert.equal(await pruefen(dialog([]), { endkontrolle: [] }, auto), undefined); assert.equal(gefragt, 0)
  assert.equal(await pruefen(dialog(null), firma, auto), null)
  const k = await pruefen(dialog([{ text: 'Probefahrt', stand: 'ok' }, { text: 'Drehmoment', stand: 'entfaellt' }]), firma, auto)
  assert.ok(Date.parse(k.am)); assert.equal(kontrolleText(k), 'Probefahrt ✓, Drehmoment: entfällt'); assert.equal(kontrolleText(null), '')
})
