import test from 'node:test'
import assert from 'node:assert/strict'
import { tauschFolge } from '../src/lib/ziehen.js'
import { passt } from '../src/lib/dateiziel.js'

test('Umsortieren: Nachbartausche ergeben genau die gewünschte Reihenfolge, für jede Kombination', () => {
  const ids = ['a', 'b', 'c', 'd', 'e']
  for (const id of ids) for (const ziel of ids) for (const nach of [true, false]) {
    const l = [...ids]
    for (const n of tauschFolge(ids, id, ziel, nach)) {
      const i = l.indexOf(id), j = l.indexOf(n)
      assert.equal(Math.abs(i - j), 1, 'nur direkte Nachbarn tauschen');
      [l[i], l[j]] = [l[j], l[i]]
    }
    const soll = ids.filter((x) => x !== id || id === ziel)
    if (id !== ziel) soll.splice(soll.indexOf(ziel) + (nach ? 1 : 0), 0, id)
    assert.deepEqual(l, soll, `${id} → ${ziel} ${nach}`)
  }
  assert.deepEqual(tauschFolge(ids, 'a', 'weg', true), [])
})
test('Datei passt zum Feld: Endung, Art und Gruppe', () => {
  assert.ok(passt({ name: 'Auszug.CSV', type: '' }, '.xml,.csv'))
  assert.ok(passt({ name: 'foto.jpg', type: 'image/jpeg' }, 'image/*'))
  assert.ok(passt({ type: 'application/pdf' }, '.xml,.pdf'), 'während des Ziehens ist nur die Art bekannt')
  assert.ok(passt({ name: 'x.beliebig' }, ''))
  assert.ok(!passt({ name: 'foto.jpg', type: 'image/jpeg' }, '.csv,.txt'))
  assert.ok(!passt({ name: 'rechnung.csv.exe', type: 'application/x-msdownload' }, '.csv'))
  assert.ok(!passt({ type: 'image/png' }, '.pdf'))
})
