import test from 'node:test'
import assert from 'node:assert/strict'
import { feierabend, jePerson, vergessen, werIstDran } from '../src/lib/stempel.js'
import { ausLokal, lokalInput } from '../src/lib/format.js'
import { bausteinRecht, darf, rechteMerken } from '../src/lib/rechte.js'

const jetzt = new Date('2026-12-23T11:00:00Z')   // 12:00 Uhr in der Werkstatt
const z = (x) => ({ id: x.person + x.start, auftrag_id: 'a', ende: null, eigen: false, ...x, start: `2026-12-23T${x.start}:00+01:00` })
const l = [z({ person: 'max@x', start: '08:00' }), z({ person: 'eva@x', start: '11:30' }), z({ person: 'eva@x', start: '09:00', ende: '2026-12-23T10:00:00+01:00', auftrag_id: 'b' }), z({ person: 'uli@x', start: '07:00', ende: '2026-12-23T07:30:00+01:00' })]

test('Je Mitarbeiter: laufend zuerst, Zeiten des Tages zusammengezählt', () => {
  assert.deepEqual(jePerson(l, jetzt).map((p) => [p.person, p.minuten, p.laeuft?.auftrag_id]), [['eva@x', 90, 'a'], ['max@x', 240, 'a'], ['uli@x', 30, undefined]])
})
test('Wer ist dran: der Chef liest Namen, Kollegen nur dass jemand arbeitet', () => {
  const name = (p) => p.split('@')[0]
  assert.equal(werIstDran(l, 'a', name), 'Gerade dran: eva, max')
  assert.equal(werIstDran(l, 'b', name), null, 'beendete Stempel zählen nicht')
  assert.equal(werIstDran(l.map((x) => ({ ...x, person: null })), 'a', name), 'Gerade dran: ein Kollege')
  assert.equal(werIstDran([{ ...l[0], eigen: true }, l[1]], 'a', name), 'Gerade dran: Du, eva')
  assert.equal(werIstDran([{ ...l[0], eigen: true }], 'a', name), 'Du arbeitest gerade daran')
})
test('Vergessen auszustempeln: Feierabend am Tag des Einstempelns nachtragen', () => {
  const alt = { start: '2026-12-22T07:00:00Z', ende: null }
  assert.equal(vergessen(alt, jetzt), true)
  assert.equal(vergessen(l[0], jetzt), false)
  const f = (e, x = alt) => feierabend(x, e, { ausLokal, lokalInput }, jetzt)
  assert.equal(f('17:30'), '2026-12-22T16:30:00.000Z')
  assert.equal(f('17.30'), '2026-12-22T16:30:00.000Z')
  for (const e of ['7:00', '25:00', 'halb sechs', '', null]) assert.throws(() => f(e), Error, String(e))
  assert.throws(() => f('18:00', l[0]), /Zukunft/)
})
test('Baustein „Wer arbeitet gerade“ nur für Chefs', () => {
  assert.equal(bausteinRecht('stempel'), 'chef')
  rechteMerken(['rechnungen'], false); assert.equal(darf('chef'), false); assert.equal(darf('rechnungen'), true)
  rechteMerken(['rechnungen'], true); assert.equal(darf('chef'), true)
  rechteMerken(null)
})

test('Zeiten je Tag zusammengefasst, neuester zuerst', async () => {
  const { jeTag } = await import('../src/lib/stempel.js')
  const l = jeTag([{ id: 1, start: '2026-12-23T08:00:00Z', ende: '2026-12-23T08:30:00Z' }, { id: 2, start: '2026-12-23T09:00:00Z', ende: '2026-12-23T09:15:00Z' }, { id: 3, start: '2026-12-24T09:00:00Z', ende: null }],
    new Date('2026-12-24T09:10:00Z'), (d) => d.slice(0, 10))
  assert.deepEqual(l.map((t) => [t.tag, t.minuten, t.zeiten.length, t.laeuft]), [['2026-12-24', 10, 1, true], ['2026-12-23', 45, 2, false]])
})
