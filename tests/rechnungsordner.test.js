import test from 'node:test'
import assert from 'node:assert/strict'
import { abgleich, ablageOrt, dateiname, ordnerFehler, seitenweise } from '../src/lib/rechnungsordner.js'

const fehlt = () => Object.assign(new Error('weg'), { name: 'NotFoundError' })
/** Ordner im Speicher mit derselben Schnittstelle wie im Browser */
function ordner(opt = {}) {
  const inhalt = new Map()
  return { kind: 'directory', inhalt, async *entries() { yield* inhalt },
    async getDirectoryHandle(n, { create } = {}) { if (opt.zu) throw Object.assign(new Error('zu'), { name: 'NotAllowedError' }); if (!inhalt.has(n)) { if (!create) throw fehlt(); inhalt.set(n, ordner(opt)) } return inhalt.get(n) },
    async getFileHandle(n, { create } = {}) { if (!inhalt.has(n)) { if (!create) throw fehlt(); inhalt.set(n, datei(opt)) } return inhalt.get(n) } }
}
function datei(opt) {
  const d = { kind: 'file', bytes: new Uint8Array(), async getFile() { return { size: d.bytes.length, arrayBuffer: async () => d.bytes.slice().buffer } },
    async createWritable() { let neu; return { async write(b) { if (opt.voll) throw Object.assign(new Error('voll'), { name: 'QuotaExceededError' }); neu = b }, async close() { d.bytes = Uint8Array.from(neu) }, async abort() {} } } }
  return d
}
const B = (t) => new TextEncoder().encode(t), R = (n, tag = '2026-12-01') => ({ id: `id${n}`, rechnungsnr: `RE-2026-${n}`, rechnungsdatum: tag })
const belege = async (r) => ({ pdf: B(`%PDF ${r.id}`), xml: r.id === 'id2' ? null : B(`<x>${r.id}</x>`) })
const finde = (w, ...p) => p.reduce((d, n) => d?.inhalt?.get(n), w)

test('Dateinamen bleiben in ihrem Ordner', () => {
  assert.deepEqual(['RE-2026/0001', '../../böse', 'RE 7', '', null].map(dateiname), ['RE-2026-0001', 'böse', 'RE-7', '', ''])
  assert.deepEqual(ablageOrt(R(1)), { ordner: ['2026', '2026-12'], pdf: 'RE-2026-1.pdf', xml: 'RE-2026-1_xrechnung.xml' }); assert.throws(() => ablageOrt({ rechnungsnr: 'x' }))
})
test('Legt PDF und E-Rechnung in beide Ordner, beim zweiten Mal nichts mehr', async () => {
  const a = ordner(), b = ordner(), ziele = [{ key: 'lokal', wurzel: a }, { key: 'drive', wurzel: b }], ohneXml = new Set(); let geladen = 0
  const lauf = (x) => abgleich({ ziele, rechnungen: [R(1), R(2), R(3, '2027-01-02')], belege: (r) => { geladen++; return belege(r) }, ohneXml, ...x })
  const e = await lauf(); assert.deepEqual([e.lokal.neu, e.drive.neu, geladen], [3, 3, 3]); assert.deepEqual([...ohneXml], ['id2'])
  assert.ok(finde(a, '2026', '2026-12', 'RE-2026-1.pdf')); assert.ok(finde(b, '2027', '2027-01', 'RE-2026-3_xrechnung.xml')); assert.equal(finde(a, '2026', '2026-12', 'RE-2026-2_xrechnung.xml'), undefined)
  const n = await lauf(); assert.deepEqual([n.lokal.neu, n.lokal.da, geladen], [0, 3, 3])
  // Eine Datei gelöscht, eine abgebrochen (leer): nur diese kommen wieder
  finde(a, '2026', '2026-12').inhalt.delete('RE-2026-1.pdf'); finde(b, '2027', '2027-01', 'RE-2026-3.pdf').bytes = new Uint8Array()
  const w = await lauf(); assert.deepEqual([w.lokal.neu, w.drive.neu], [1, 1]); assert.equal(finde(b, '2027', '2027-01', 'RE-2026-3.pdf').bytes.length, 8)
})
test('Verändertes wird gemeldet, aber nie überschrieben', async () => {
  const a = ordner(), lauf = (x) => abgleich({ ziele: [{ key: 'lokal', wurzel: a }], rechnungen: [R(1)], belege, ...x })
  await lauf(); const f = finde(a, '2026', '2026-12', 'RE-2026-1.pdf'); f.bytes = B('%PDF anders')
  const e = await lauf({ gruendlich: true }); assert.deepEqual(e.lokal.abweichend, ['RE-2026-1.pdf']); assert.deepEqual(f.bytes, B('%PDF anders'))
})
test('Ein kaputter Ordner oder eine kaputte Rechnung hält den Rest nicht auf', async () => {
  const gut = ordner(), rechnungen = [R(1), R(9), R(3)]
  const e = await abgleich({ ziele: [{ key: 'lokal', wurzel: ordner({ zu: true }) }, { key: 'drive', wurzel: gut }], rechnungen, belege: (r) => { if (r.id === 'id9') throw new Error('PDF-Archiv: Prüfsumme stimmt nicht.'); return belege(r) } })
  assert.match(e.lokal.kaputt, /nicht erlaubt/); assert.equal(e.drive.neu, 2); assert.deepEqual(e.drive.fehler, [{ nr: 'RE-2026-9', text: 'PDF-Archiv: Prüfsumme stimmt nicht.' }])
  const v = await abgleich({ ziele: [{ key: 'lokal', wurzel: ordner({ voll: true }) }], rechnungen, belege }); assert.match(v.lokal.kaputt, /voll/); assert.match(ordnerFehler(fehlt()), /nicht mehr da/)
})
test('Mehr Rechnungen, als der Server auf einmal liefert: keine fehlt', async () => {
  const alle = Array.from({ length: 2300 }, (_, i) => i)
  for (const grenze of [1000, 500]) assert.deepEqual(await seitenweise(async (von, bis) => alle.slice(von, Math.min(bis + 1, von + grenze))), alle)
  assert.deepEqual(await seitenweise(async () => []), [])
})
