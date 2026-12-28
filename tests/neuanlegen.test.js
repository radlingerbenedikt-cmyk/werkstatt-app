import test from 'node:test'
import assert from 'node:assert/strict'
import { neuAnleger } from '../src/lib/neuanlegen.js'

const tisch = () => { const t = new Map(); return { t, finden: async (id) => t.get(id), einfuegen: async (w) => { if (t.has(w.id)) throw new Error('duplicate key'); t.set(w.id, w); return w }, aendern: async (id, w) => { t.set(id, { ...t.get(id), ...w }); return t.get(id) } } }
let n = 0; const nr = () => `k${++n}`

test('Antwort verloren: Der zweite Versuch findet den Eintrag und nimmt die neue Eingabe', async () => {
  const db = tisch(), echt = db.einfuegen; let weg = true
  db.einfuegen = async (w) => { const r = await echt(w); if (weg) { weg = false; throw new TypeError('Failed to fetch') } return r }
  const los = neuAnleger(db, nr)
  await assert.rejects(los({ name: 'Mai' })); assert.equal((await los({ name: 'Maier' })).name, 'Maier'); assert.equal(db.t.size, 1)
  await los({ name: 'Huber' }); assert.equal(db.t.size, 2)                       // danach wieder ein eigener Eintrag
})
test('Abgelehnt: Der zweite Versuch legt ganz normal an. Ist auch die Suche gestört, wird nichts angelegt', async () => {
  const db = tisch(), echt = db.einfuegen; db.einfuegen = async () => { throw new Error('Pflichtfeld') }
  const los = neuAnleger(db, nr); await assert.rejects(los({}), /Pflichtfeld/); db.einfuegen = echt
  const suche = db.finden; db.finden = async () => { throw new TypeError('Failed to fetch') }; await assert.rejects(los({ a: 1 })); assert.equal(db.t.size, 0)
  db.finden = suche; await los({ a: 1 }); assert.equal(db.t.size, 1)
})
