import test from 'node:test'
import assert from 'node:assert/strict'
import { bicFehler, eanFehler, emailFehler, ibanFehler, kennzeichenFehler, kennzeichenUeblich, kmAuffaellig, kmFehler, plzFehler, pruefen, telefonFehler, ustIdFehler, zwischen } from '../src/lib/gueltig.js'
import { einrichtungsCheck, rechnungsAngabenFalsch } from '../src/lib/freigabe.js'
import { offeneListe, stornierbar, stornoText } from '../src/lib/offen.js'
import { zahlstatus } from '../src/lib/vorgaenge.js'

const gut = (fn, l) => l.forEach((v) => assert.equal(fn(v), '', `${v}`))
const schlecht = (fn, l) => l.forEach((v) => assert.notEqual(fn(v), '', `${v}`))

test('Stammdaten: Richtiges geht durch, Falsches bekommt einen Satz', () => {
  gut(emailFehler, ['', null, 'a@b.de', 'vor.nach+x@sub.firma.com']); schlecht(emailFehler, ['info', 'a@b', 'a b@c.de', 'a@b.de, c@d.de'])
  gut(plzFehler, ['', '83022', '01067']); schlecht(plzFehler, ['8302', '830221', 'abcde']); assert.equal(plzFehler('5020', 'AT'), '')
  gut(telefonFehler, ['', '+49 8031 / 123-45', '(08031) 12345', '0171.1234567']); schlecht(telefonFehler, ['0171abc', '12', '++49'])
  gut(ustIdFehler, ['', 'DE123456789', 'de 123 456 789', 'ATU12345678']); schlecht(ustIdFehler, ['DE9405027', '123', '123456789'])
  gut(ibanFehler, ['', 'DE89 3704 0044 0532 0130 00', 'GB82WEST12345698765432']); schlecht(ibanFehler, ['DE63 8929 9577 190', 'DE89370400440532013001'])
  gut(bicFehler, ['', 'COBADEFFXXX', 'cobadeff']); schlecht(bicFehler, ['Bdkgignma'])
  gut(kennzeichenFehler, ['', 'RO-AB 123', 'ROAB123', 'M A 1H', 'Y-123456', 'W 12345 X', '06-1234']); schlecht(kennzeichenFehler, ['abc', '-', 'RO<1>', 'x'.repeat(16) + '1'])
  assert.ok(kennzeichenUeblich('RO-AB 123E') && !kennzeichenUeblich('Y-123456'))
  gut(eanFehler, ['', '4006381333931', '96385074', 'EIGEN-1', '12345']); schlecht(eanFehler, ['4006381333932', '96385075'])
  gut(kmFehler, ['', '85000', '85.000', '85000 km', 0]); schlecht(kmFehler, ['85abc', '-5', '99999999'])
  gut(zwischen(0, 30), ['', null, '19', '7,5']); schlecht(zwischen(0, 30), ['120', '-1', 'abc'])
})

test('Vor dem Speichern: alte Fehler halten nicht auf, neue schon', () => {
  pruefen([['E-Mail', 'kaputt', emailFehler, 'kaputt'], ['PLZ', '83022', plzFehler]])
  assert.throws(() => pruefen([['E-Mail', 'kaputt2', emailFehler, 'kaputt']]), /E-Mail: Das ist keine/)
  assert.throws(() => pruefen([['E-Mail', 'kaputt', emailFehler]]), /E-Mail/)
})

test('Firmendaten: Der Haken kommt nur, wenn alles stimmt', () => {
  const f = { name: 'A', strasse: 'B 1', plz: '83022', ort: 'C', steuernummer: '1', telefon: '1', stundensatz_netto: 90, standard_ust: 19, standard_zahlungsziel_tage: 14 }
  assert.ok(einrichtungsCheck(f).every((x) => x.ok))
  const falsch = einrichtungsCheck({ ...f, iban: 'DE63 8929 9577 190', bic: 'Bdkgignma', ust_id: 'DE9405027' }).filter((x) => x.falsch)
  assert.deepEqual(falsch.map((x) => x.name), ['IBAN', 'BIC', 'USt-IdNr.'])
  assert.deepEqual(rechnungsAngabenFalsch({ iban: 'DE89370400440532013000' }), [])
  assert.deepEqual(rechnungsAngabenFalsch(null), [])
})

test('Überzahlung zählt nicht gegen andere offene Rechnungen', () => {
  const o = offeneListe([{ offen: '1000.50' }, { offen: '-79.15' }, { offen: 0 }])
  assert.equal(o.summe, 1000.5); assert.equal(o.guthaben, 79.15); assert.equal(o.offen.length, 1)
  assert.equal(offeneListe(null).guthaben, 0)
  const z = zahlstatus({ status: 'festgeschrieben', typ: 'rechnung', summe_brutto: 720.85, zahlung: [{ betrag: 800 }] })
  assert.equal(z.zuviel, 79.15); assert.equal(z.key, 'bezahlt')
})

test('Zahlung stornieren: einmal, und nie an der Bank vorbei', () => {
  const l = [{ id: 1, betrag: 800 }, { id: 2, betrag: 50, bemerkung: 'Bank: Müller' }, { id: 3, betrag: -800, bemerkung: stornoText(1, 'vertippt') }, { id: 11, betrag: 5 }]
  assert.deepEqual([...stornierbar(l)], [11])
  assert.deepEqual([...stornierbar(l.slice(0, 1))], [1])
})

test('Leihwagen: zu viele Kilometer fallen auf', () => {
  const jetzt = new Date('2026-12-27T12:00:00Z')
  assert.match(kmAuffaellig(12010, 999999, '2026-12-27T11:58:00Z', jetzt), /987\.989 km in höchstens einem Tag/)
  assert.equal(kmAuffaellig(12010, 12900, '2026-12-27T08:00:00Z', jetzt), '')
  assert.equal(kmAuffaellig(0, 9000, '2026-12-20T12:00:00Z', jetzt), '')
})
test('DOT und Datenübernahme mit getrennten Namen', async () => {
  const { dotFehler } = await import('../src/lib/gueltig.js'), { autoZuordnung, wandleZeile } = await import('../src/lib/datenuebernahme.js')
  assert.equal(dotFehler('2423', new Date('2026-12-27')), ''); assert.notEqual(dotFehler('9923', new Date('2026-12-27')), ''); assert.notEqual(dotFehler('2440', new Date('2026-12-27')), '')
  const zu = autoZuordnung(['Name', 'Vorname', 'Ort'], ['kunde'])
  assert.equal(zu.name, undefined)
  const k = wandleZeile(['Testmann 1', 'Hans', 'Aising'], zu, ['kunde']).kunde
  assert.deepEqual([k.nachname, k.vorname], ['Testmann 1', 'Hans'])
  assert.equal(wandleZeile(['Muster GmbH', '', 'Aising'], zu, ['kunde']).kunde.firmenname, 'Muster GmbH')
  assert.deepEqual([autoZuordnung(['Name', 'Ort'], ['kunde']).name], [0])
})
