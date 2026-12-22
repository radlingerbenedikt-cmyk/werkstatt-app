import test from 'node:test'
import assert from 'node:assert/strict'
import { geraetAufraeumen } from '../src/lib/aufraeumen.js'

const speicher = (o) => ({ get length() { return Object.keys(o).length }, key: (i) => Object.keys(o)[i], getItem: (k) => o[k] ?? null, setItem: (k, v) => { o[k] = v }, removeItem: (k) => { delete o[k] } })
test('Nach dem Abmelden bleiben weder Assistent-Verlauf noch Notizen im Browser', () => {
  const o = {
    'werkstatt-assistent': '[{"text":"Kunde Müller"}]', 'werkstatt-theme': 'dark',
    'werkstatt.dashboard.v2:u1': JSON.stringify({ v: 2, z: 99, aktiv: 'a1', ansichten: [{ id: 'a1', name: 'X', b: [{ id: 'notiz-1', g: 6, t: 'geheim' }, { id: 'hu', g: 6 }] }] }),
    'werkstatt.dashboard.v2:u2': 'kaputt geheim',
  }
  geraetAufraeumen(speicher(o))
  assert.ok(!JSON.stringify(o).match(/geheim|Müller/))
  const s = JSON.parse(o['werkstatt.dashboard.v2:u1'])
  assert.equal(s.z, 0)   // der Stand aus dem Konto gewinnt
  assert.deepEqual(s.ansichten[0].b.map((b) => b.id), ['notiz-1', 'hu'])
  assert.equal(o['werkstatt-theme'], 'dark')
})
test('Gesperrter Speicher stört das Abmelden nicht', () => assert.doesNotThrow(() => geraetAufraeumen({ removeItem() { throw Error('gesperrt') } })))
