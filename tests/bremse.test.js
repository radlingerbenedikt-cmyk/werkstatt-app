import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bremseBald, bremseErinnerungen, bremseTermin } from '../src/lib/bremse.js'
import { anlaesse } from '../src/lib/durchsicht.js'

const w = (am, erstellt, arbeit = 'Bremsflüssigkeit', fahrzeug_id = 'f1') => ({ arbeit, faellig_am: am, erstellt_am: erstellt, fahrzeug_id })
const heute = '2026-12-25'
const kunde = { id: 'k1', aktiv: true, erinnerung_ok: true, anzeigename: 'Max Muster', mobil: '0170', email: 'm@example.org' }
const auto = { id: 'f1', aktiv: true, kennzeichen: 'RO-A 1', marke: 'VW', modell: 'Golf', kunde }

test('Der neueste Eintrag gilt, und ein späterer Wechsel macht ihn ungültig', () => {
  const l = [w('2026-01-31', '2024-01-10T08:00:00Z'), w('2028-01-31', '2026-01-10T08:00:00Z'), w('2025-01-31', '2026-05-10T08:00:00Z', 'Ölwechsel')]
  assert.equal(bremseTermin(l), '2028-01-31')
  assert.equal(bremseTermin(l, ['2026-01-09T08:00:00Z']), '2028-01-31')      // der Auftrag, bei dem das Etikett entstand
  assert.equal(bremseTermin(l, ['2026-06-01T08:00:00Z']), null)
  assert.equal(bremseTermin([]), null)
  assert.equal(bremseBald('2027-02-20', heute), true); assert.equal(bremseBald('2027-03-31', heute), false); assert.equal(bremseBald(null, heute), false)
})

test('Erinnerung: fällig ja, zu früh, uralt, schon geschickt, stillgelegt oder abgemeldet nein', () => {
  const r = (o = {}) => bremseErinnerungen({ wartung: [w('2027-01-31', '2025-01-10T08:00:00Z')], fahrzeuge: [auto], heute, ...o })
  assert.equal(r().length, 1); assert.equal(r()[0].info, 'Bremsflüssigkeit fällig 01/2027'); assert.equal(r()[0].telefon, '0170')
  assert.equal(r({ gesendet: [r()[0].bezug] }).length, 0)
  assert.equal(r({ wartung: [w('2027-06-30', '2025-01-10T08:00:00Z')] }).length, 0)
  assert.equal(r({ wartung: [w('2025-06-30', '2023-01-10T08:00:00Z')] }).length, 0)
  assert.equal(r({ fahrzeuge: [{ ...auto, aktiv: false }] }).length, 0)
  assert.equal(r({ fahrzeuge: [{ ...auto, kunde: { ...kunde, erinnerung_ok: false } }] }).length, 0)
  const pos = (status, bezeichnung = 'Bremsflüssigkeit wechseln') => [{ fahrzeug_id: 'f1', annahme_am: '2026-11-02T08:00:00Z', status, auftragsposition: [{ bezeichnung }] }]
  assert.equal(r({ auftraege: pos('fertig', 'Beläge erneuern, Bremsflüssigkeit geprüft') }).length, 1)
  assert.equal(r({ auftraege: pos('fertig') }).length, 0); assert.equal(r({ auftraege: pos('storniert') }).length, 1)
})

test('Check-in: eingetragener Termin geht vor der Vermutung', () => {
  const jetzt = new Date('2026-12-25T10:00:00Z'), fz = { erstzulassung: '2015-01-01' }
  const grund = (wartung) => anlaesse({ fz, wartung, jetzt }).find((x) => x.key === 'bremsfluessigkeit')?.grund
  assert.match(grund([]), /2 Jahren/)
  assert.equal(grund([w('2027-01-31', '2025-01-10T08:00:00Z')]), 'Bremsflüssigkeit fällig 01/2027')
  assert.equal(grund([w('2028-06-30', '2026-06-10T08:00:00Z')]), undefined)
})
