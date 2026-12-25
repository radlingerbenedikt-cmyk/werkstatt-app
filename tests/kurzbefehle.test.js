import test from 'node:test'
import assert from 'node:assert/strict'
import { IM_AUFTRAG, KURZBEFEHLE, RUHE, TASTEN, ziffernWaechter } from '../src/lib/kurzbefehle.js'

/** Spielt Tasten mit Uhrzeit ab und liefert, welche Ziffern ausgelöst haben */
function spiele(tasten) {
  const aus = []; let jetzt = 0, plan = null
  const w = ziffernWaechter((k) => aus.push(k), { warten: (f, ms) => (plan = { f, um: jetzt + ms }), vergessen: () => { plan = null } })
  const bis = (t) => { if (plan && plan.um <= t) { const p = plan; jetzt = p.um; p.f() } jetzt = t }
  for (const [k, t, darf] of tasten) { bis(t); w.taste(k, t, darf) }
  bis(1e9)
  return aus.join('')
}

test('Kurzbefehle: jede Ziffer einmal, jede hat ein Ziel', () => {
  assert.equal(new Set(KURZBEFEHLE.map((b) => b.taste)).size, KURZBEFEHLE.length)
  for (const b of KURZBEFEHLE) { assert.match(b.taste, /^[1-9]$/); assert.ok(b.suche || b.ziel.startsWith('/')) }
})
test('Kurzbefehle: einzelne Ziffer löst aus, auch zwei mit Pause dazwischen', () => {
  assert.equal(spiele([['3', 1000]]), '3')
  assert.equal(spiele([['3', 1000], ['1', 1000 + RUHE + 50]]), '31')
})
test('Kurzbefehle: Handscanner und getippte Beträge lösen nie aus', () => {
  const scan = (text, takt) => [...text].map((c, i) => [c, 1000 + i * takt])
  for (const takt of [2, 15, 60, 120, 200]) {
    assert.equal(spiele(scan('4006381333931', takt)), '', `Scan ohne Enter, ${takt} ms`)
    assert.equal(spiele([...scan('250', takt), ['Enter', 1000 + 3 * takt]]), '')
  }
  assert.equal(spiele([['S', 1000], ['3', 1015]]), '')
})
test('Kurzbefehle: direkt nach Esc zählt die Ziffer, Enter direkt danach hebt sie auf', () => {
  assert.equal(spiele([['Escape', 1000], ['3', 1040]]), '3')
  assert.equal(spiele([['3', 1000], ['Enter', 1030]]), '')
})
test('Kurzbefehle: im Eingabefeld, und null oder Buchstaben, passiert nichts', () => {
  assert.equal(spiele([['3', 1000, false]]), '')
  assert.equal(spiele([['0', 1000], ['x', 2000]]), '')
})
test('Kurzbefehle: Buchstaben im Auftrag nur einzeln, nie beim Scannen einer Teilenummer', () => {
  const lauf = (tasten) => { const aus = []; let plan = null, jetzt = 0
    const w = ziffernWaechter((k) => aus.push(k), { tasten: TASTEN, warten: (f, ms) => (plan = { f, um: jetzt + ms }), vergessen: () => { plan = null } })
    const bis = (t) => { if (plan && plan.um <= t) { const p = plan; p.f(); plan = null } jetzt = t }
    for (const [k, t] of tasten) { bis(t); w.taste(k, t) } bis(1e9); return aus.join('') }
  assert.equal(lauf([['t', 1000]]), 't')
  assert.equal(lauf([...'tep-1987302'].map((c, i) => [c, 1000 + i * 20])), '')
  assert.equal(new Set(IM_AUFTRAG.map(([k]) => k)).size, IM_AUFTRAG.length)
})
