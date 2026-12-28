import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ERNSTFALL } from '../src/lib/ernstfall.js'
import { pruefePositionen } from '../src/lib/positionsart.js'
import { laender, landZeile, plzFehler } from '../src/lib/land.js'
import { plzWeit } from '../src/lib/gueltig.js'
import { gleicheKunden, nummerKern } from '../src/lib/doppelkunde.js'
import { festpreisPosition } from '../src/lib/festpreis.js'
import { positionNetto } from '../src/lib/steuer.js'

test('Postleitzahl je Land, Anschrift im Ausland mit Land', () => {
  for (const [p, l] of [['83022', 'DE'], ['5020', 'AT'], ['8001', 'CH'], ['39100', 'IT'], ['1012 AB', 'NL'], ['00-950', 'PL'], ['110 00', 'CZ'], ['irgendwas', 'XX'], ['', 'AT'], ['83022', undefined]]) assert.equal(plzFehler(p, l), '', `${p} ${l}`)
  for (const [p, l] of [['5020', 'DE'], ['5020', undefined], ['83022', 'AT'], ['50', 'CH'], ['1012', 'NL']]) assert.ok(plzFehler(p, l), `${p} ${l}`)
  assert.match(plzFehler('5020', 'DE'), /Land umstellen/)
  assert.equal(landZeile('DE'), null); assert.equal(landZeile(null), null); assert.equal(landZeile('AT'), 'ÖSTERREICH'); assert.equal(landZeile('US'), 'US')
  assert.equal(laender('US').at(-1).value, 'US'); assert.equal(laender('AT').length, laender().length)
  for (const p of ['5020', '83022', 'SW1A 1AA', '']) assert.equal(plzWeit(p), ''); for (const p of ['12', 'abcde', '1234567890123']) assert.ok(plzWeit(p))
})
test('Doppelte Kunden: Nummer, E-Mail oder voller Name, nicht bloß der Nachname', () => {
  for (const n of ['0171 2345678', '+49 171 2345678', '0049 (0)171 / 23 45 678'.replace('(0)', ''), '0171-2345678']) assert.equal(nummerKern(n), '1712345678', n)
  assert.equal(nummerKern('123'), '')
  const l = [{ id: 1, vorname: 'Max', nachname: 'Mustermann', mobil: '+49 171 2345678', email: 'max@x.de' }, { id: 2, firmenname: 'Bau GmbH' }, { id: 3, vorname: 'Eva', nachname: 'Mustermann' }]
  const wer = (f) => gleicheKunden(l, f).map((x) => [x.kunde.id, x.grund])
  assert.deepEqual(wer({ vorname: 'max ', nachname: 'MUSTERMANN' }), [[1, 'gleicher Name']])
  assert.deepEqual(wer({ nachname: 'Mustermann' }), []); assert.deepEqual(wer({ nachname: 'Anders', telefon: '0171/2345678' }), [[1, 'gleiche Telefonnummer']])
  assert.deepEqual(wer({ nachname: 'Neu', email: 'MAX@x.de' }), [[1, 'gleiche E-Mail']]); assert.deepEqual(wer({ firmenname: 'Bau  GmbH' }), [[2, 'gleicher Name']]); assert.deepEqual(wer({}), [])
})
test('Festpreis vom Aktionstag trifft den Bruttopreis auf den Cent', () => {
  for (let c = 1; c < 30000; c += 7) for (const satz of [19, 7, 0]) {
    const p = festpreisPosition({ leistung: 'Öl', festpreis_brutto: c / 100 }, satz, 'x', 'a'), n = positionNetto(p)
    assert.ok(Math.abs(Math.round(n * (100 + satz)) - c) <= 1, `${c} ${satz}`)
  }
  const p = festpreisPosition({ leistung: 'Ölwechsel', festpreis_brutto: '79.00' }, 19, 'x', 'a')
  assert.equal(Math.round(positionNetto(p) * 119), 7900); assert.equal(p.einheit, 'pausch.')
  assert.equal(festpreisPosition({ festpreis_brutto: null }, 19, 'x', 'a'), null); assert.equal(festpreisPosition(null, 19, 'x', 'a'), null)
})

test('Anleitung zum Zurückspielen nennt dieselben Befehle wie die README, Paketinhalt ohne Preiswarnung', () => {
  const liesmich = readFileSync(new URL('../README.md', import.meta.url), 'utf8'), text = ERNSTFALL.flatMap(([, s]) => s).join('\n')
  for (const b of ['npm run sicherung-ueben', 'node scripts/wiederherstellen.mjs <sicherung.zip>', 'node scripts/wiederherstellen.mjs --speicher', 'psql "<Verbindungsadresse>" -v ON_ERROR_STOP=1 -f wiederherstellung/daten.sql']) { assert.ok(liesmich.includes(b), b); assert.ok(text.includes(b), b) }
  const pos = (bezeichnung) => [{ id: 'a', pos: 1, bezeichnung, menge: 1, einheit: 'pausch.', einzelpreis_netto: 0, ust_satz: 19 }]
  assert.deepEqual(pruefePositionen(pos('inkl. Ölfilter')).je, {}); assert.match(JSON.stringify(pruefePositionen(pos('Ölwechsel')).je), /Preis fehlt/)
})
