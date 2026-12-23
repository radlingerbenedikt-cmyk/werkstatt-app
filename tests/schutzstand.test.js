import test from 'node:test'
import assert from 'node:assert/strict'
import { sicherheitsCheck } from '../src/lib/schutzstand.js'

const JETZT = Date.parse('2026-12-23T12:00:00Z'), GESTERN = '2026-12-23T01:00:00Z'
const chef = { email: 'c@x.de', freigeschaltet: true, rolle: 'chef', zwei_faktor: true, letzte_anmeldung: GESTERN }
const geselle = { email: 'g@x.de', freigeschaltet: true, rolle: 'mitarbeiter', rechte: ['lager'], letzte_anmeldung: GESTERN }
const gut = { zwei_faktor_pflicht: true, vorpruefung_aktiv: true, konten: [chef, geselle] }
const stand = { seit: '2026-10-01T00:00:00Z', nacht_am: GESTERN, soll_extern: true, extern_am: GESTERN }
const offen = (z, s) => sicherheitsCheck(z, s, JETZT).filter((p) => !p.ok).map((p) => p.text)

test('Alles eingerichtet: nichts offen', () => assert.deepEqual(offen(gut, stand), []))
test('Jede Lücke wird einzeln gemeldet', () => {
  assert.deepEqual(offen({ ...gut, konten: [{ ...chef, zwei_faktor: false }, geselle] }, stand), ['Chef-Konten mit Zwei-Faktor geschützt'])
  assert.deepEqual(offen({ ...gut, zwei_faktor_pflicht: false }, stand), ['Zwei-Faktor ist Pflicht für alle'])
  assert.deepEqual(offen(gut, { ...stand, nacht_am: '2026-12-19T01:00:00Z' }), ['Nachtsicherung läuft'])
  assert.deepEqual(offen(gut, { ...stand, soll_extern: false }), ['Sicherung liegt auch außer Haus'])
  assert.deepEqual(offen({ ...gut, konten: [chef, { ...geselle, rechte: ['rechnungen', 'bank', 'einkauf', 'lager', 'preise', 'loeschen', 'einstellungen'] }] }, stand), ['Mitarbeiter haben nur nötige Rechte'])
  assert.deepEqual(offen({ ...gut, konten: [chef, { ...geselle, letzte_anmeldung: '2026-08-01T00:00:00Z' }] }, stand), ['Keine vergessenen Konten'])
})
test('Nicht Lesbares gilt nie als erledigt', () => {
  assert.equal(offen({ konten: [{ ...chef, zwei_faktor: null }] }, null).length, 5)
  assert.ok(offen({}, null).includes('Chef-Konten mit Zwei-Faktor geschützt'))
})
