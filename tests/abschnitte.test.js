import test from 'node:test'
import assert from 'node:assert/strict'
import { abschnitte } from '../src/lib/ablauf.js'
import { NAV, gruppeOffen, navFuer } from '../src/lib/menue.js'
import { navAktiv } from '../src/lib/design.js'

test('Aufträge in Abschnitten: Abrechnen zuerst, früher Termin zuerst, ohne Termin ans Ende, nichts fehlt', () => {
  const a = (id, status, mehr = {}) => ({ id, status, termin: null, unterschrieben_am: null, ...mehr })
  const l = [a(1, 'angenommen'), a(2, 'angenommen', { termin: '2027-01-05T08:00:00Z' }), a(3, 'angenommen', { termin: '2027-01-02T08:00:00Z' }), a(4, 'in_arbeit'), a(5, 'fertig'), a(6, 'angenommen', { angebot: 'offen' })]
  const r = abschnitte(l)
  assert.deepEqual(r.map((g) => g.key), ['abrechnen', 'arbeit', 'annahme', 'angebot'])
  assert.deepEqual(r[2].liste.map((x) => x.id), [3, 2, 1]); assert.equal(r.flatMap((g) => g.liste).length, l.length); assert.deepEqual(abschnitte([]), [])
})
test('Seitenleiste: Angebote, Aufträge und Rechnungen eigene Punkte, nie zwei zugleich aktiv', () => {
  const links = NAV.find((g) => g.gruppe === 'Vorgänge').links.map(([p]) => p), aktiv = (p, s = '') => links.filter((l) => navAktiv(p, l, s))
  assert.deepEqual(aktiv('/vorgaenge'), ['/vorgaenge']); assert.deepEqual(aktiv('/vorgaenge', '?art=angebote'), ['/vorgaenge?art=angebote'])
  assert.deepEqual(aktiv('/auftraege/7'), ['/auftraege']); assert.deepEqual(aktiv('/rechnungen'), ['/rechnungen'])
  assert.ok(!navFuer((r) => r !== 'rechnungen').flatMap((g) => g.links).some(([p]) => p === '/rechnungen'))
})
test('Klappgruppen: eigene Wahl geht vor, Unsinn wird übergangen', () => {
  assert.equal(gruppeOffen({ gruppe: 'Geld', zu: true }, {}), false); assert.equal(gruppeOffen({ gruppe: 'Geld', zu: true }, { Geld: true }), true)
  assert.equal(gruppeOffen({ gruppe: 'Kunden' }, { Kunden: false }), false); assert.equal(gruppeOffen({ gruppe: 'Kunden' }, { Kunden: 'x' }), true)
})
