import test from 'node:test'
import assert from 'node:assert/strict'
import { berechtigt, faellig, frist, istHochvolt, stoffSummen, themenAktuell } from '../src/lib/pflichten.js'
import { heuteZuTun } from '../src/lib/heuteZuTun.js'
const H = '2026-12-28'

test('Fristen: überfällig, bald, gut und ohne Termin', () => {
  assert.deepEqual(['2026-12-27', '2026-12-20', H, '2026-12-29', '2027-01-27', '2027-01-28', null].map((d) => frist(d, H).text), ['seit gestern überfällig', 'seit 8 Tagen überfällig', 'heute fällig', 'morgen fällig', 'in 30 Tagen fällig', 'in Ordnung', 'kein Termin'])
})
test('Nur der neueste Stand zählt, Storniertes und Ausgeblendetes nicht', () => {
  const u = [{ thema: 'Hebebühne', datum: '2025-01-01', naechste: '2026-01-01' }, { thema: 'hebebühne ', datum: '2026-02-01', naechste: '2027-02-15' }, { thema: 'Brand', datum: '2025-01-01', naechste: '2026-01-01', storniert: true }]
  assert.equal(themenAktuell(u).length, 1)
  const n = [{ mitarbeiter_id: 1, art: 'Hochvolt-Qualifikation', gueltig_bis: '2026-01-01' }, { mitarbeiter_id: 1, art: 'Hochvolt-Qualifikation', gueltig_bis: '2028-01-01' }, { mitarbeiter_id: 2, art: 'Hochvolt-Qualifikation', gueltig_bis: '2026-12-01' }, { mitarbeiter_id: 3, art: 'Klima-Sachkunde', erworben: '2020-01-01' }]
  const g = [{ aktiv: true, naechste: '2027-01-05' }, { aktiv: true, gesperrt: true }, { aktiv: false, naechste: '2020-01-01' }, { aktiv: true, naechste: null }]
  assert.equal(faellig({ geraete: g, unterweisungen: u, nachweise: n }, H), 3)
  assert.deepEqual(berechtigt(n, 'Hochvolt', [{ id: 1, name: 'Sepp' }, { id: 2, name: 'Resi' }, { id: 3, name: 'Max' }], H), ['Sepp'])
  assert.deepEqual(['Elektro', 'Hybrid (Benzin)', 'Plug-in-Hybrid', 'Diesel', null].map(istHochvolt), [true, true, true, false, false])
  assert.equal(heuteZuTun({ tag: H, pflichten: 3 })[0].ziel, '/nachweise'); assert.equal(heuteZuTun({ tag: H }).length, 0)
})
test('Summen je Stoff ohne Rundungsfehler und ohne Storniertes', () => {
  const s = (stoff, vorgang, menge, einheit, storniert) => ({ stoff, vorgang, menge, einheit, storniert })
  assert.deepEqual(stoffSummen([s('Altöl', 'abgegeben', '0.1', 'l'), s('Altöl ', 'abgegeben', 0.2, 'l'), s('Altöl', 'abgegeben', 5, 'l', true), s('Altöl', 'abgegeben', 3, 'kg')]), [{ stoff: 'Altöl', vorgang: 'abgegeben', einheit: 'l', menge: 0.3 }, { stoff: 'Altöl', vorgang: 'abgegeben', einheit: 'kg', menge: 3 }])
})
