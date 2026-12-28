import { test } from 'node:test'
import assert from 'node:assert/strict'
import { geldHeute, offenePunkte } from '../src/lib/tagesabschluss.js'
import { anstehend, terminBezug, terminText } from '../src/lib/terminerinnerung.js'
import { erinnernAlle } from '../supabase/functions/termin-erinnern/erinnern.js'

test('Tagesabschluss: Geld und offene Punkte', () => {
  const g = geldHeute([{ typ: 'rechnung', summe_netto: '100.10', summe_brutto: '119.12' }, { typ: 'storno', summe_netto: '-50', summe_brutto: '-59.5' }], [{ betrag: '10.1', art: 'bar' }, { betrag: '0.2', art: 'bar' }, { betrag: 20, art: 'karte' }])
  assert.deepEqual(g, { anzahl: 1, stornos: 1, netto: 50.1, brutto: 59.62, bezahlt: 30.3, arten: [['Bar', 10.3], ['Karte', 20]] })
  assert.deepEqual(offenePunkte({ uhren: 1, teileRot: 2 }).map((p) => p.text), ['1 Uhr läuft noch', '2 Termine haben noch nicht bestellte Teile']); assert.deepEqual(offenePunkte({}), [])
})
test('Terminerinnerung: wer ansteht, Kennung und Text', () => {
  const a = (id, termin, x) => ({ id, termin, status: 'angenommen', ...x })
  const l = [a('heute', '2027-01-08T14:00:00Z'), a('mo', '2027-01-11T08:00:00Z'), a('sa', '2027-01-09T08:00:00+00:00'), a('di', '2027-01-12T08:00:00Z'), a('da', '2027-01-11T08:00:00Z', { da_seit: 'x' }), a('weg', '2027-01-11T08:00:00Z', { status: 'storniert' }), a('ohne', null)]
  assert.deepEqual(anstehend(l, '2027-01-08').map((x) => x.id), ['sa', 'mo'])   // Freitag: bis Montag
  assert.equal(terminBezug(a('x', '2027-01-11T09:05:00+01:00')), 'termin:x:20270111T0805')
  const t = terminText({ termin: '2027-01-11T08:00:00Z', anrede: 'Frau', nachname: 'Huber', kennzeichen: 'RO-A 1' }, { name: 'W', telefon: '08031 1' })
  assert.equal(t.betreff, 'Ihr Termin am Montag, 11. Januar um 09:00 Uhr'); assert.match(t.text, /^Hallo Frau Huber,[\s\S]*RO-A 1[\s\S]*08031 1[\s\S]*Viele Grüße\nW/)
})
test('Terminerinnerung auf dem Server: ein Fehler hält die anderen nicht auf, ohne Vermerk wird angehalten', async () => {
  const termine = ['a@b.de', 'kaputt', 'c@d.de'].map((email, i) => ({ auftrag: `${i}`, termin: '2027-01-11T08:00:00Z', email, nachname: 'X' }))
  const lauf = (meldung = () => ({})) => { const raus = [], gemeldet = []; const db = { rpc: async (n, p) => n === 'termine_erinnern_holen' ? { data: { an: true, termine, firma: { name: 'W' } } } : (gemeldet.push(p), meldung(p)) }
    return { raus, gemeldet, r: erinnernAlle({ db, cfg: { from: 'w@w.de' }, senden: async (m) => raus.push(m.an[0]) }) } }
  const x = lauf(); assert.deepEqual(await x.r, { an: true, gesendet: 2, fehler: 1 }); assert.deepEqual(x.raus, ['a@b.de', 'c@d.de']); assert.match(x.gemeldet[1].p_fehler, /Ungültige/); assert.equal(x.gemeldet[0].p_fehler, null)
  const y = lauf(() => ({ error: { code: '500' } })); const err = console.error; console.error = () => {}; await assert.rejects(y.r, /angehalten/); console.error = err; assert.deepEqual(y.raus, ['a@b.de']); assert.equal(y.gemeldet.length, 2)
})
