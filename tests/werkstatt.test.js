import test from 'node:test'
import assert from 'node:assert/strict'
import { naechsterName, platzArt, verschieben } from '../src/lib/werkstatt.js'
import { amPlatz, teamAuswahl } from '../src/lib/team.js'

test('Neuer Platz bekommt die kleinste freie Nummer, auch neben ausgeblendeten', () => {
  assert.equal(naechsterName('Bühne', []), 'Bühne 1')
  assert.equal(naechsterName('Bühne', [{ name: 'Bühne 1' }, { name: ' bühne 2 ', aktiv: false }, { name: 'Bühne 4' }]), 'Bühne 3')
})
test('Verschieben ändert nur, was nötig ist, und repariert doppelte Nummern', () => {
  const l = [{ id: 'a', sort: 1 }, { id: 'b', sort: 2 }, { id: 'c', sort: 3 }]
  assert.deepEqual(verschieben(l, 'c', -1), [{ id: 'c', sort: 2 }, { id: 'b', sort: 3 }])
  assert.deepEqual(verschieben(l, 'a', -1), []); assert.deepEqual(verschieben(l, 'c', 1), []); assert.deepEqual(verschieben(l, 'x', 1), [])
  assert.deepEqual(verschieben([{ id: 'a', sort: 0 }, { id: 'b', sort: 0 }], 'b', -1), [{ id: 'b', sort: 1 }, { id: 'a', sort: 2 }])
})
test('Bezeichnung: eigene vor Art; Mitarbeiter ohne Konto in den Vorschlägen, mit Konto nicht doppelt', () => {
  assert.equal(platzArt({ typ: 'Klimaservice', art: 'platz' }), 'Klimaservice'); assert.equal(platzArt({ art: 'buehne' }), 'Hebebühne')
  const t = { team: ['resi.maier@x.de'], namen: {}, leute: [{ name: 'Sepp', platz: 'p' }, { name: 'Resi M.', email: 'resi.maier@x.de', platz: 'p' }] }
  assert.deepEqual(teamAuswahl(t), ['Resi Maier', 'Sepp']); assert.equal(amPlatz('p', t), 'Sepp, Resi Maier'); assert.equal(amPlatz('q', t), '')
  assert.deepEqual(teamAuswahl({ team: [], namen: {} }), [])
})
