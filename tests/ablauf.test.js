import test from 'node:test'
import assert from 'node:assert/strict'
import { ablauf, gruppe, gueltigeRechnung } from '../src/lib/ablauf.js'

const weg = (auftrag, rest) => { const x = ablauf({ auftrag, ...rest }); return x && [x.stand, x.aktion] }
const re = { id: 'r1', typ: 'rechnung', status: 'festgeschrieben' }

test('Der Weg vom Check-in bis zur Zahlung, Schritt für Schritt', () => {
  assert.deepEqual(weg({ status: 'angenommen' }), [0, 'checkin'])
  assert.deepEqual(weg({ status: 'angenommen', unterschrieben_am: 'x' }), [1, 'beginnen'])
  assert.deepEqual(weg({ status: 'in_arbeit' }), [1, 'positionen'])
  assert.deepEqual(weg({ status: 'in_arbeit' }, { anzahlPositionen: 2 }), [1, 'fertig'])
  assert.deepEqual(weg({ status: 'fertig' }), [1, 'positionen'], 'ohne Positionen gibt es nichts abzurechnen')
  assert.deepEqual(weg({ status: 'fertig' }, { anzahlPositionen: 2 }), [3, 'abrechnen'])
  assert.deepEqual(weg({ status: 'fertig' }, { anzahlPositionen: 2, rechnungen: [{ ...re, status: 'entwurf' }] }), [3, 'entwurf'])
  assert.deepEqual(weg({ status: 'abgerechnet' }, { rechnungen: [re], offen: 12.5 }), [4, 'rechnung'])
  assert.deepEqual(weg({ status: 'abgerechnet' }, { rechnungen: [re], offen: 0 }), [5, null])
  assert.equal(weg({ status: 'storniert' }), null)
})
test('Angebot kommt vor Check-in und Arbeit, danach geht es normal weiter', () => {
  const a = { status: 'angenommen', angebot: 'offen' }
  assert.deepEqual(weg(a), [0, 'positionen'])
  assert.deepEqual(weg(a, { anzahlPositionen: 1 }), [0, 'angebot'])
  assert.deepEqual(weg({ ...a, angebot: 'verschickt' }, { anzahlPositionen: 1 }), [0, 'zusage'])
  assert.deepEqual(weg({ ...a, angebot: 'zugesagt' }, { anzahlPositionen: 1 }), [0, 'checkin'])
  assert.deepEqual([gruppe(a), gruppe({ ...a, angebot: 'zugesagt' })], ['angebot', 'annahme'])
})
test('Unbekannter offener Betrag gilt nie als bezahlt', () => assert.deepEqual(weg({ status: 'abgerechnet' }, { rechnungen: [re] }), [4, 'rechnung']))
test('Ohne Recht auf Rechnungen: Kunde informieren statt abrechnen', () => {
  const ohne = { anzahlPositionen: 1, darfRechnung: false }
  assert.deepEqual(weg({ status: 'fertig' }, ohne), [3, 'informieren'])
  assert.deepEqual(weg({ status: 'fertig', benachrichtigt_am: 'x' }, ohne), [3, null])
  assert.deepEqual(weg({ status: 'abgerechnet' }, ohne), [4, null])
})
test('Stornierte Rechnung zählt nicht, die neue schon', () => {
  const storno = { id: 's1', typ: 'storno', status: 'festgeschrieben', storno_von_id: 'r1' }
  assert.equal(gueltigeRechnung([re, storno]), null)
  assert.equal(gueltigeRechnung([re, storno, { ...re, id: 'r2' }]).id, 'r2')
  assert.deepEqual(weg({ status: 'fertig' }, { anzahlPositionen: 1, rechnungen: [re, storno] }), [3, 'abrechnen'])
})
test('Gruppen der Auftragsliste', () => {
  assert.deepEqual([{ status: 'angenommen' }, { status: 'angenommen', unterschrieben_am: 'x' }, { status: 'in_arbeit' }, { status: 'fertig' }, { status: 'abgerechnet' }].map(gruppe), ['annahme', 'arbeit', 'arbeit', 'abrechnen', null])
})
