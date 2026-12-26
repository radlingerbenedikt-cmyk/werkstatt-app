import test from 'node:test'
import assert from 'node:assert/strict'
import { autorName, teamAuswahl, teamText, teamWert } from '../src/lib/team.js'
import { istEinzelheit, pfadGueltig, schreibt } from '../src/lib/fenster.js'
import { VORLAGEN, bleibtVerborgen, rechteText } from '../src/lib/rechte.js'

const T = { team: ['max.huber@example.org', 'Anna@example.org', 'info@example.org'], namen: { 'anna@example.org': 'Anna B.', 'info@example.org': 'Max Huber' } }

test('Name im Team: gewählter Name, sonst aus der E-Mail; Dienste heißen Du', () => {
  assert.equal(autorName('anna@example.org', T.namen), 'Anna B.'); assert.equal(autorName('ANNA@example.org', T.namen), 'Anna B.')
  assert.equal(autorName('max.huber@example.org', {}), 'Max Huber'); assert.equal(autorName('postgres', {}), 'Du'); assert.equal(autorName('', {}), 'Du')
  assert.equal(autorName('Sepp vom Hof', {}), 'Sepp vom Hof'); assert.equal(autorName('constructor', {}), 'constructor'); assert.equal(autorName('@x', {}), '@x')
})
test('Feld „zuständig“: Name rein, E-Mail raus; Mehrdeutiges und Freies bleibt Text', () => {
  assert.equal(teamWert(' anna b. ', T), 'Anna@example.org'); assert.equal(teamWert('anna@example.org', T), 'Anna@example.org')
  assert.equal(teamWert('Max Huber', T), 'Max Huber')      // zwei Konten zeigen denselben Namen: nicht raten
  assert.equal(teamWert('Lehrling', T), 'Lehrling'); assert.equal(teamWert('', T), '')
  assert.equal(teamText('Anna@example.org', T.namen), 'Anna B.'); assert.equal(teamText(null), ''); assert.equal(teamText('Sepp'), 'Sepp')
  assert.deepEqual(teamAuswahl(T), ['Anna B.', 'Max Huber'])
})
test('Zweites Fenster: nur Schreibendes meldet, Lesendes nie (sonst laden sich beide endlos nach)', () => {
  const u = (p) => `https://x.supabase.co/rest/v1/${p}`
  for (const [p, m] of [['auftrag?id=eq.1', 'PATCH'], ['ticket', 'POST'], ['auftragsposition?id=eq.1', 'DELETE'], ['rpc/paket_einfuegen', 'POST'], ['rpc/zeit_start', 'POST'], ['rpc/auftrag_zusammenfuehren', 'POST'], ['rpc/rechnung_festschreiben', 'POST'], ['rpc/scan_buchen', 'POST']]) assert.equal(schreibt(u(p), m), true, p)
  for (const p of ['neues_zaehler', 'neues_gelesen', 'stempel_liste', 'scan_liste', 'team_liste', 'cockpit_tag', 'cockpit_monate', 'bi_umsatz_monat', 'kapazitaet_woche', 'uebersicht_lesen', 'zugang_ich', 'teile_offen', 'office_status', 'bonus_stand', 'sicherung_stand', 'datenschutz_angaben', 'impressum_angaben', 'portal_lesen', 'altteil_pfand', 'vk_preis', 'warenkorb_abgleich', 'leihvertrag_kosten', 'fehler_liste', 'fehler_melden', 'assistent_abfrage', 'loeschfristen_stand', 'kunde_auskunft', 'pruefe_hashkette']) assert.equal(schreibt(u('rpc/' + p), 'POST'), false, p)
  assert.equal(schreibt(u('auftrag'), 'GET'), false); assert.equal(schreibt('https://x/auth/v1/token', 'POST'), false); assert.equal(schreibt(undefined), false)
})
test('Zweites Fenster: nur eigene Seiten, keine fremden Adressen', () => {
  assert.ok(pfadGueltig('/auftraege/1b2-c?x=1')); for (const p of ['//evil.example', 'https://evil.example', 'javascript:alert(1)', '/a b', null, '/' + 'x'.repeat(400)]) assert.equal(!!pfadGueltig(p), false, String(p))
  assert.ok(istEinzelheit('/auftraege/123')); assert.ok(!istEinzelheit('/auftraege')); assert.ok(!istEinzelheit('/plan'))
})
test('Rechte je Funktion: jede Vorlage eindeutig, Annahme ohne Kontostände', () => {
  assert.equal(new Set(VORLAGEN.map(([, r]) => String([...r].sort()))).size, VORLAGEN.length)
  const annahme = VORLAGEN.find(([n]) => n === 'Annahme')[1]
  assert.deepEqual(bleibtVerborgen(annahme), ['Kontostände und Kontoumsätze']); assert.equal(bleibtVerborgen([]).length, 2)
  assert.equal(rechteText(['bank', 'rechnungen']), 'Buchhaltung')
})
