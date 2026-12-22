import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { alsText, belehrung, bestaetigen, impressumAbschnitte, impressumFehlt, mailAuftrag, mailWiderruf } from '../supabase/functions/_shared/recht.js'
import { einwilligungen, empfaengerTeilen } from '../src/lib/werbung.js'

const F = { name: 'Muster GmbH', geschaeftsfuehrer: 'Mia Muster', strasse: 'Weg 1', plz: '12345', ort: 'Ort', telefon: '0123', email: 'a@b.de', ust_id: 'DE1', handelsregister: 'AG X HRB 1', url: 'https://app.example/' }
const ID = '00000000-0000-0000-0000-000000000001'

test('Impressum: Angaben, leere Teile fehlen, keine Steuernummer', () => {
  const t = impressumAbschnitte({ ...F, steuernummer: 'GEHEIM' }).flat().join('\n')
  for (const w of ['Muster GmbH', 'Mia Muster', 'Weg 1', '12345 Ort', 'a@b.de', 'DE1', 'HRB 1']) assert.ok(t.includes(w), w)
  assert.ok(!/GEHEIM|undefined|null|Streitbeilegung/.test(t))
  assert.match(impressumAbschnitte({ ...F, schlichtung: 'nein' }).flat().join(), /nicht bereit/)
})
test('Impressum: fehlende Pflichtangaben je Rechtsform', () => {
  assert.deepEqual(impressumFehlt(F), [])
  assert.deepEqual(impressumFehlt({ ...F, geschaeftsfuehrer: '', handelsregister: '' }), ['Geschäftsführer', 'Handelsregister'])
  assert.deepEqual(impressumFehlt({ ...F, name: 'Kfz Muster', handelsregister: '' }), ['Inhaber (Vor- und Nachname)'])
})
test('Belehrung nennt Betrieb, Online-Widerruf und Wertersatz', () => {
  const t = alsText(belehrung(F))
  for (const w of ['vierzehn Tage', 'https://app.example/#/widerruf', 'Muster GmbH, Weg 1, 12345 Ort', 'angemessenen Betrag', 'MUSTER-WIDERRUFSFORMULAR']) assert.ok(t.includes(w), w)
  assert.ok(!/undefined|null/.test(alsText(belehrung({}))))
})
test('Bestätigungen: Inhalt, Datum und Uhrzeit in deutscher Zeit', () => {
  const w = mailWiderruf({ firma: F, an: 'k@x.de', name: 'Petra', vertrag: 'Auftrag 7', eingang_am: '2026-12-01T22:30:15Z' })
  for (const x of ['Petra', 'Auftrag 7', 'k@x.de', '01.12.2026', '23:30:15']) assert.ok(w.text.includes(x), x)
  const a = (sofort_beginn) => mailAuftrag({ firma: F, text: 'Bremse', brutto: 119, ust_satz: '19.00', auftragsnr: 'AU-1', am: '2026-12-01T10:00:00Z', name: 'Petra', sofort_beginn }).text
  assert.match(a(true), /119,00\s€ inkl. 19 %[\s\S]*stimme ausdrücklich zu[\s\S]*WIDERRUFSRECHT/)
  assert.match(a(false), /beginnen deshalb erst danach/)
})
test('Versand: nur Angaben aus der Datenbank, einmalig, nach Fehler wieder frei', async () => {
  const log = []
  const w = { holen: async () => ({ an: 'db@x.de', name: 'P', vertrag: 'V', eingang_am: '2026-12-01T10:00:00Z', firma: F }), freigeben: async (...x) => log.push(['frei', ...x]), senden: async (m) => log.push(['mail', m.an, m.text.includes('BÖSE')]) }
  assert.deepEqual(await bestaetigen({ art: 'widerruf', id: ID, an: 'opfer@x.de', text: 'BÖSE' }, w), { status: 200, body: { ok: true } })
  assert.deepEqual(log, [['mail', 'db@x.de', false]])
  assert.equal((await bestaetigen({ art: 'widerruf', id: ID }, { ...w, holen: async () => null })).body.ok, false)
  for (const b of [null, {}, { art: 'x', id: ID }, { art: 'widerruf', id: '1' }]) assert.equal((await bestaetigen(b, w)).status, 400)
  const still = console.error; console.error = () => {}
  const r = await bestaetigen({ art: 'auftrag', id: ID }, { ...w, holen: async () => ({ an: 'x@y.de', brutto: 1, ust_satz: 19, am: 0, firma: F }), senden: async () => { throw new Error('SMTP geheim') } })
  console.error = still
  assert.equal(r.status, 502); assert.ok(!JSON.stringify(r).includes('geheim')); assert.deepEqual(log.at(-1), ['frei', 'auftrag', ID])
})
test('Bewertungen nur mit Einwilligung, Erinnerungen nur nach Bestätigung auch ohne', () => {
  const { mail, telefon } = einwilligungen([{ kunde_id: 1, zweck: 'werbung_email' }, { kunde_id: 2, zweck: 'werbung_telefon' }, { kunde_id: 3, zweck: 'werbung_email', widerrufen_am: 'x' }])
  assert.deepEqual([[...mail], [...telefon]], [[1], [2]])
  const rows = [{ kunde_id: 1 }, { kunde_id: 3 }]
  assert.deepEqual(empfaengerTeilen('bewertung', rows, mail, true).senden, [rows[0]])
  assert.deepEqual(empfaengerTeilen('hu', rows, mail).senden, [rows[0]])
  assert.equal(empfaengerTeilen('aktion', rows, mail, true).senden.length, 2)
})
test('Edge Function reicht nur Kennung weiter und nutzt den Service-Schlüssel', () => {
  const s = fs.readFileSync(new URL('../supabase/functions/kunden-bestaetigung/index.ts', import.meta.url), 'utf8')
  assert.match(s, /bestaetigen\(await req\.json/); assert.match(s, /SERVICE_ROLE_KEY/)
})
