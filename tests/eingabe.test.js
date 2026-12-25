import test from 'node:test'
import assert from 'node:assert/strict'
import { bicGueltig, bicText, datumLesen, datumPflicht, finHinweis, finPruefziffer, huVorbei, ibanText, monatLesen, monatText } from '../src/lib/eingabe.js'
const H = '2026-12-25'
test('Datum in jeder üblichen Schreibweise', () => {
  for (const t of ['1.3.18', '01.03.2018', '010318', '01032018', '1/3/18', '1-3-2018', '2018-03-01']) assert.equal(datumLesen(t, H), '2018-03-01', t)
  assert.equal(datumLesen('5.6.98', H), '1998-06-05'); assert.equal(datumLesen('', H), '')
  for (const t of ['31.2.20', '1.13.20', 'abc', '1.3', '2018-02-30']) assert.equal(datumLesen(t, H), null, t)
})
test('HU: nur Monat und Jahr, gespeichert wird der letzte Tag', () => {
  for (const t of ['11/26', '1126', '11.2026', '112026', '11 26', '2026-11', '15.11.2026']) assert.equal(monatLesen(t, H), '2026-11-30', t)
  assert.equal(monatLesen('2/28', H), '2028-02-29')
  for (const t of ['13/26', '0/26', '1', 'x']) assert.equal(monatLesen(t, H), null, t)
  assert.equal(monatText('2026-11-15'), '11/2026')
  assert.equal(huVorbei('2026-12-01', H), false); assert.equal(huVorbei('2026-11-30', H), true); assert.equal(huVorbei(null, H), false)
})
test('Unlesbares Datum wird beim Speichern gemeldet', () => { assert.throws(() => datumPflicht('31.2.20', 'Erstzulassung'), /Erstzulassung/); assert.equal(datumPflicht('', 'x'), null) })
test('Prüfziffer der FIN aus Feld 3', () => {
  assert.equal(finPruefziffer('A1BS31Z0430336179'), '4')
  assert.equal(finPruefziffer('a1bs 31z0 4303 36179'), '4')
  assert.notEqual(finPruefziffer('A1BS31Z0430336197'), '4')   // Zahlendreher fällt auf
  assert.equal(finPruefziffer('A1BS31Z043033617'), null); assert.match(finHinweis('A1BS'), /noch 13/); assert.match(finHinweis('O1BS31Z0430336179'), /I, O und Q/)
})
test('IBAN in Vierergruppen, BIC groß', () => {
  assert.equal(ibanText('de89370400440532013000'), 'DE89 3704 0044 0532 0130 00'); assert.equal(ibanText(ibanText('DE89370400440532013000')), 'DE89 3704 0044 0532 0130 00')
  assert.equal(ibanText('Muster'), 'Muster'); assert.equal(ibanText(null), '')
  assert.equal(bicText('cobadeff xxx'), 'COBADEFFXXX'); assert.equal(bicGueltig('cobadeffxxx'), true); assert.equal(bicGueltig('COBA'), false)
})
