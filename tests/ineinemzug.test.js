import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mitVermerk } from '../src/lib/versand.js'
import { bestandsDifferenz, blockweise } from '../src/lib/bloecke.js'

const lies = (d) => readFileSync(new URL(`../src/${d}`, import.meta.url), 'utf8')
const warten = async () => {}

test('verschickt, aber nicht vermerkt: kein Fehler, kein zweiter Versand', async () => {
  let gesendet = 0; const v = []
  const r = await mitVermerk(async () => { gesendet++; return { id: 'm1' } }, async (x) => { v.push(x.status); throw new Error('Netz') }, { warten })
  assert.equal(gesendet, 1); assert.equal(r.vermerkt, false); assert.deepEqual(v, ['gesendet', 'gesendet', 'gesendet'])
})
test('Vermerk klappt beim zweiten Anlauf und steht nur einmal', async () => {
  const v = []; let n = 0
  const r = await mitVermerk(async () => ({ id: 'm1' }), async (x) => { if (++n === 1) throw new Error('Netz'); v.push(x) }, { warten })
  assert.equal(r.vermerkt, true); assert.deepEqual(v, [{ status: 'gesendet', nachricht_id: 'm1' }])
})
test('gescheiterter Versand bleibt ein Fehler und wird vermerkt', async () => {
  const v = []
  await assert.rejects(mitVermerk(async () => { throw new Error('abgelehnt') }, async (x) => { v.push(x) }, { warten }), /abgelehnt/)
  assert.deepEqual(v, [{ status: 'fehler', fehler: 'abgelehnt' }])
  await assert.rejects(mitVermerk(async () => { throw new Error('abgelehnt') }, () => { throw new Error('Vermerk') }, { warten }), /abgelehnt/)
})

// Kleine Tabelle; bricht beim n-ten Einfügen ab, wahlweise erst nach dem Speichern (Antwort verloren)
const tab = (abbruchBei, nachher) => {
  const zeilen = new Map(); let n = 0
  return { zeilen, vorhandene: async (ids) => ids.filter((i) => zeilen.has(i)), einfuegen: async (z) => {
    n++
    if (n === abbruchBei && !nachher) throw new Error('Netz')
    for (const x of z) { if (zeilen.has(x.id)) throw new Error('duplicate key'); zeilen.set(x.id, x) }
    if (n === abbruchBei) throw new Error('Netz')
  } }
}
for (const nachher of [false, true]) test(`Übernahme nach Abbruch fortsetzen (${nachher ? 'Antwort verloren' : 'nicht angekommen'})`, async () => {
  const liste = Array.from({ length: 25 }, (_, i) => ({ daten: { nr: i } })), db = tab(2, nachher)
  await assert.rejects(blockweise(liste, (x) => x.daten, db, { block: 10 }), /Netz/)
  assert.equal(await blockweise(liste, (x) => x.daten, db, { block: 10 }), 25)
  assert.deepEqual([...db.zeilen.values()].map((x) => x.nr).sort((a, b) => a - b), liste.map((_, i) => i))
  assert.equal(await blockweise(liste, (x) => x.daten, db, { block: 10 }), 25)
  assert.equal(db.zeilen.size, 25)
})
test('Bestand: zweiter Versuch bucht nichts mehr', () => {
  assert.equal(bestandsDifferenz(10, undefined), 10); assert.equal(bestandsDifferenz(10, 10), 0); assert.equal(bestandsDifferenz(0.3, 0.1), 0.2); assert.equal(bestandsDifferenz(2, 5), -3)
})
test('Oberfläche nutzt die Vorgänge in einem Zug', () => {
  assert.match(lies('ERechnungImport.jsx'), /wareneingang_anlegen/); assert.doesNotMatch(lies('ERechnungImport.jsx'), /\.insert\(/)
  assert.match(lies('pages/Bestellungen.jsx'), /bestellung_anlegen/); assert.match(lies('pages/Kooperation.jsx'), /sammelrechnung_erstellen/)
  for (const d of ['MailVersand.jsx', 'Annahme.jsx', 'pages/Kundenbindung.jsx']) { assert.match(lies(d), /mitVermerk\(/); assert.doesNotMatch(lies(d), /status: 'gesendet', nachricht_id/) }
})
