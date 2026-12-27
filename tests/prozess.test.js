import test from 'node:test'
import assert from 'node:assert/strict'
import { gesamt, prozess } from '../src/lib/prozess.js'
import { zeitWahl } from '../src/lib/uhrzeit.js'
import { jeArbeit } from '../src/lib/stempel.js'

const K = { mobil: '0170 1' }, leer = { checks: [], freigaben: [] }
const farben = (a, d = leer) => Object.fromEntries(prozess({ kunde: K, fahrzeug_id: 'f', ...a }, d).map((x) => [x.key, x.farbe]))
test('Ampel: vom Termin bis fertig', () => {
  assert.deepEqual(farben({ status: 'angenommen' }), { checkin: 'grau', durchsicht: 'grau', kontakt: 'gelb', freigabe: 'gruen' })
  assert.deepEqual(farben({ status: 'angenommen', da_seit: 'x' }), { checkin: 'gelb', durchsicht: 'gelb', kontakt: 'gelb', freigabe: 'gruen' })
  assert.deepEqual(farben({ status: 'in_arbeit', unterschrieben_am: 'x', kontakt_weg: 'sms' }, { checks: [{ art: 'annahme' }], freigaben: [] }), { checkin: 'gruen', durchsicht: 'gruen', kontakt: 'gruen', freigabe: 'gruen' })
  assert.deepEqual(farben({ status: 'fertig' }), { checkin: 'rot', durchsicht: 'rot', kontakt: 'rot', freigabe: 'gruen' })
  assert.equal(farben({ status: 'fertig', benachrichtigt_am: 'x' }).kontakt, 'gruen')
  assert.deepEqual(prozess({ status: 'abgerechnet' }, leer), []); assert.deepEqual(prozess({ status: 'storniert' }, leer), []); assert.deepEqual(prozess(null), [])
})
test('Ampel: Freigabe, Kostengrenze, Angebot', () => {
  const pos = [{ menge: 2, einzelpreis_netto: 100, rabatt_prozent: 0 }], a = { status: 'in_arbeit', kostengrenze: 150 }
  assert.equal(farben(a, { ...leer, positionen: pos }).freigabe, 'rot')
  assert.equal(farben(a, { checks: [], freigaben: [{ status: 'freigegeben', betrag_netto: 50 }], positionen: pos }).freigabe, 'gruen')
  assert.equal(farben({ ...a, kostengrenze: null }, { ...leer, positionen: pos }).freigabe, 'gruen'); assert.equal(farben({ ...a, angebot: 'zugesagt' }, { ...leer, positionen: pos }).freigabe, 'gruen')
  assert.equal(farben({ status: 'in_arbeit' }, { checks: [], freigaben: [{ status: 'offen' }] }).freigabe, 'gelb')
  assert.equal(farben({ status: 'angenommen', angebot: 'verschickt' }).freigabe, 'gelb'); assert.equal(farben({ status: 'in_arbeit', angebot: 'verschickt' }).freigabe, 'rot')
})
test('Ampel: ohne Daten keine falsche Aussage, ohne Auto keine Durchsicht, ohne Nummer rot', () => {
  assert.deepEqual(Object.keys(farben({ status: 'in_arbeit' }, { checks: null, freigaben: null })), ['checkin', 'kontakt'])
  assert.equal('durchsicht' in farben({ status: 'in_arbeit', fahrzeug_id: null }), false); assert.equal(farben({ status: 'in_arbeit', kunde: {} }).kontakt, 'rot')
  assert.equal(gesamt([{ farbe: 'gruen' }, { farbe: 'rot' }, { farbe: 'gelb' }]), 'rot'); assert.equal(gesamt([]), 'grau')
})
test('Uhrzeit: 15-Minuten-Schritte, krummer Bestandswert bleibt', () => {
  const l = (w) => { const x = zeitWahl(w); return [...x.tag, ...x.nacht] }
  assert.equal(l('').length, 96); assert.ok(l('').every((t) => Number(t.slice(3)) % 15 === 0)); assert.equal(zeitWahl('').tag[0], '05:00')
  assert.equal(l('10:07').length, 97); assert.equal(l('10:07:00').filter((t) => t === '10:07').length, 1); assert.equal(new Set(l('23:59')).size, 97)
})
test('Zeit je Arbeit', () => {
  const z = (arbeit, a, b) => ({ arbeit, start: `2026-01-01T0${a}:00:00Z`, ende: b && `2026-01-01T0${b}:00:00Z` }), jetzt = new Date('2026-01-01T09:00:00Z')
  assert.deepEqual(jeArbeit([z(null, 1, 2)], jetzt), [])
  assert.deepEqual(jeArbeit([z(null, 1, 4), z('Öl', 4, 5), z('Bremse', 5, 7), z('Öl', 8)], jetzt).map((x) => [x.name, x.minuten]), [['Öl', 120], ['Bremse', 120], ['Ganzer Auftrag', 180]])
})
