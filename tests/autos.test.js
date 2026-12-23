import test from 'node:test'
import assert from 'node:assert/strict'
import { SPALTEN, aufteilen, hinweis, spalte, verschieben, wann } from '../src/lib/autos.js'

const jetzt = new Date('2026-12-23T10:00:00Z')
const tag = (n, z = '08:00') => new Date(Date.parse(`2026-12-23T${z}:00+01:00`) + n * 86400000).toISOString()
const auto = (x) => ({ id: 'x', status: 'angenommen', fahrzeug_id: 'f', annahme_am: tag(-9), ...x })

test('Jedes Auto steht in genau einer Spalte; der Hof geht vor', () => {
  assert.equal(spalte(auto()), 'kommt')
  assert.equal(spalte(auto({ angebot: 'offen' })), 'angebot')
  assert.equal(spalte(auto({ angebot: 'verschickt' })), 'angebot')
  assert.equal(spalte(auto({ angebot: 'zugesagt' })), 'kommt')
  assert.equal(spalte(auto({ angebot: 'offen', da_seit: tag(0) })), 'hof')
  assert.equal(spalte(auto({ unterschrieben_am: tag(0) })), 'hof')
  assert.equal(spalte(auto({ status: 'in_arbeit' })), 'hof')
  assert.equal(spalte(auto({ status: 'fertig', da_seit: tag(0) })), 'fertig')
})
test('Eine Woche im Blick: spätere Termine und Aufträge ohne Auto stehen getrennt, nichts geht verloren', () => {
  const l = [auto({ id: 'heute', termin: tag(0) }), auto({ id: 'in7', termin: tag(7, '17:00') }), auto({ id: 'in8', termin: tag(8, '00:30') }), auto({ id: 'ohne' }),
    auto({ id: 'alt', termin: tag(-2) }), auto({ id: 'sammel', status: 'in_arbeit', fahrzeug_id: null }), auto({ id: 'neu', fahrzeug_id: null, angebot: 'offen' })]
  const r = aufteilen(l, jetzt)
  assert.deepEqual(r.spalten.kommt.map((a) => a.id), ['ohne', 'alt', 'heute', 'in7'])
  assert.deepEqual([r.spaeter.map((a) => a.id), r.ohneAuto.map((a) => a.id), r.spalten.angebot.map((a) => a.id)], [['in8'], ['sammel'], ['neu']])
  assert.equal(Object.values(r.spalten).flat().length + r.spaeter.length + r.ohneAuto.length, l.length)
})
test('Karte sagt, wann es kommt und was zu tun ist', () => {
  assert.equal(wann(auto({ termin: tag(0, '14:00') }), jetzt), 'Heute 14:00')
  assert.equal(wann(auto({ termin: tag(1) }), jetzt), 'Morgen 08:00')
  assert.equal(wann(auto({ da_seit: tag(-1, '23:30') }), jetzt), 'seit gestern')
  assert.equal(wann(auto({ da_seit: tag(-3) }), jetzt), 'seit 3 Tagen')
  assert.equal(wann(auto({ status: 'in_arbeit' }), jetzt), '', 'nicht geraten, wenn es niemand eingetragen hat')
  const h = (x) => { const r = hinweis(auto(x), jetzt); return [r.text, !!r.eilt] }
  assert.deepEqual(h({}), ['Termin fehlt', true])
  assert.deepEqual(h({ termin: tag(-1) }), ['Sollte schon da sein', true])
  assert.equal(hinweis(auto({ termin: tag(0, '07:00') }), jetzt), null, 'heute früh ist noch nicht überfällig')
  assert.deepEqual(h({ angebot: 'verschickt', angebot_am: tag(-1) }), ['Wartet auf Antwort des Kunden', false])
  assert.deepEqual(h({ angebot: 'verschickt', angebot_am: tag(-4) }), ['Seit 4 Tagen keine Antwort', true])
  assert.deepEqual(h({ status: 'fertig' }), ['Kunde weiß noch nicht Bescheid', true])
  assert.deepEqual(h({ status: 'in_arbeit', angebot: 'offen' }), ['Angebot schreiben', true])
})
test('Ziehen: Die Karte landet in der Zielspalte, oder die App sagt, warum nicht', () => {
  const alle = [auto(), auto({ angebot: 'offen' }), auto({ angebot: 'verschickt' }), auto({ da_seit: tag(0) }), auto({ unterschrieben_am: tag(0) }), auto({ status: 'in_arbeit' }), auto({ status: 'fertig', fertig_am: tag(0), benachrichtigt_am: tag(0) })]
  for (const a of alle) for (const ziel of Object.keys(SPALTEN)) {
    const v = verschieben(a, ziel)
    if (spalte(a) === ziel) { assert.equal(v, null); continue }
    if (v.fehler) continue
    const neu = spalte({ ...a, ...v.upd })
    if (ziel === 'angebot' && spalte(a) === 'hof') { assert.equal(neu, 'hof'); assert.equal(v.upd.angebot, 'offen') } else assert.equal(neu, ziel, JSON.stringify([a, ziel]))
  }
  assert.ok(verschieben(auto({ unterschrieben_am: 'x' }), 'kommt').fehler)
  assert.ok(verschieben(auto({ status: 'fertig' }), 'angebot').fehler)
  assert.deepEqual(verschieben(alle.at(-1), 'hof').upd, { status: 'in_arbeit', fertig_am: null, benachrichtigt_am: null })
  assert.ok(!('status' in verschieben(auto(), 'hof').upd), 'auf dem Hof heißt noch nicht in Arbeit')
})
