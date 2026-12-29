// Legt Belege mit unverwechselbaren Beträgen an und sucht sie als Mitarbeiter ohne Rechte und als Fremder in allem, was lesbar oder aufrufbar ist
import test from 'node:test'
import assert from 'node:assert/strict'
import { frischeDatenbank } from '../scripts/pglite-db.mjs'

// Diese Funktionen zeigen einem Kunden mit gültigem Portal-Link seine eigenen Rechnungen
const PORTAL = ['portal_lesen', 'portal_rechnung', 'portal_servicehistorie', 'portal_zahlungsdaten']

test('Kein Umweg zu Rechnungen und Bank ohne Recht', async () => {

const db = await frischeDatenbank()
const z = async (s, p) => (await db.query(s, p)).rows
const C = '00000000-0000-0000-0097-0000000000c1', M = '00000000-0000-0000-0097-0000000000b1'
const K = '00000000-0000-0000-0097-00000000000a', A = '00000000-0000-0000-0097-00000000000d'
await db.exec(`
insert into auth.users (id, email) values ('${C}', 'c97@example.org'), ('${M}', 'm97@example.org');
insert into mitarbeiter_zugang (user_id, email, rolle) values ('${C}', 'c97@example.org', 'chef') on conflict (user_id) do update set rolle = 'chef';
insert into mitarbeiter_zugang (user_id, email) values ('${M}', 'm97@example.org');
insert into firma (id, name, strasse, plz, ort, steuernummer, iban) values (1, 'T', 'S', '1', 'O', '1', 'DE02120300000000202051') on conflict (id) do nothing;
insert into kunde (id, nachname) values ('${K}', 'Leck');
insert into fahrzeug (id, kunde_id, kennzeichen) values ('${A}', '${K}', 'RO-LE 97');
insert into auftrag (id, kunde_id, fahrzeug_id, status) values ('${A}', '${K}', '${A}', 'fertig');
insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einheit, einzelpreis_netto, ust_satz) values ('${A}', 1, 'Arbeit', 1, 'Std', 7391.55, 19);
insert into bankumsatz (buchungsdatum, betrag, gegenpartei, verwendungszweck, import_hash) values (current_date, 6284.17, 'BANKMARKE', 'BANKMARKE', 'l97');`)

const als = async (rolle, sub) => {
  await db.exec('reset role')
  await z("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(sub ? { sub, role: rolle } : { role: rolle })])
  await db.exec('set role ' + rolle)
}
await als('authenticated', C)
const [{ id: R }] = await z(`select rechnung_aus_auftrag('${A}') id`)
await z('update rechnung set leistungsdatum = current_date where id = $1', [R])
await z('select rechnung_festschreiben($1)', [R])
const [{ rechnungsnr: NR }] = await z('select rechnungsnr from rechnung where id = $1', [R])
await z("insert into zahlung (rechnung_id, betrag, datum, art) values ($1, 1234.56, current_date, 'ueberweisung')", [R])
await db.exec('reset role')
await z("update kunde set portal_token = gen_random_uuid(), portal_bis = now() + interval '1 day' where id = $1", [K])
const [{ portal_token: T }] = await z('select portal_token from kunde where id = $1', [K])
await z("insert into werkstatt_intern.portal_sitzung (pruefwert, kunde_id, link, gueltig_bis) select h, $2::uuid, h, now() + interval '1 day' from (select werkstatt_intern.portal_pruefwert($1::uuid) h) x", [T, K])   // seit 118 öffnet nur eine Sitzung

// 6284 allein steht zufällig auch in Kennungen und Mikrosekunden: nur als Betrag oder als ganze Zahl zählen
const MARKE = new RegExp(`8795[.,]9|1404[.,]39|${NR.replace(/\W/g, '.')}|6\\.?284[.,]17|(?<![\\w.-])6284(?![\\w-])|BANKMARKE|1234[.,]56|7561[.,]38`)
for (const x of ['{"betrag":"6284.17"}', '6.284,17 €', '{"summe":6284}', 'offen 6284 €', '6284,17']) assert.match(x, MARKE)
for (const x of ['"a1b26284-6284-4628-8abc-def016284567"', '"2026-12-24T08:31:12.6284+00:00"', '"2026-12-24T08:31:12.628417Z"']) assert.doesNotMatch(x, MARKE)
const fns = await z(`select p.proname n, p.proargtypes::regtype[]::text[] t, coalesce(p.proargnames, '{}') a,
  has_function_privilege('authenticated', p.oid, 'execute') au, has_function_privilege('anon', p.oid, 'execute') an
  from pg_proc p where pronamespace = 'public'::regnamespace and prorettype <> 'trigger'::regtype`)
const rel = await z("select relname n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v') order by 1")
const LEER = '00000000-0000-4000-8000-000000000000'
const wert = (t, name, mit) => ({
  uuid: /token/.test(name) ? (mit ? T : LEER) : /auftrag/.test(name) ? A : /rechnung|^p_id$/.test(name) ? R : K,
  text: /token/.test(name) ? 'x' : /art/.test(name) ? 'umsatz' : 'x',
  date: new Date().toISOString().slice(0, 8) + '01', integer: new Date().getFullYear(), smallint: 1, bigint: 1, numeric: 1,
  boolean: true, jsonb: '{}', json: '{}', 'uuid[]': [R], 'text[]': [], 'timestamp with time zone': new Date().toISOString(),
})[t] ?? null

const ergebnis = {}
for (const [rolle, sub] of [['authenticated', C], ['authenticated', M], ['anon', null]]) {
  await als(rolle, sub)
  const f = new Set()
  let gelesen = 0, gerufen = 0
  for (const { n } of rel) {
    try {
      const t = JSON.stringify(await z(`select * from public."${n}"`)); gelesen++
      const m = t.match(MARKE); if (m) f.add(`Tabelle ${n}: ${m[0]}`)
    } catch { /* gesperrt */ }
  }
  for (const mit of [false, true]) for (const x of fns) {
    if (!(rolle === 'anon' ? x.an : x.au)) continue
    await db.exec('begin')
    try {
      const t = JSON.stringify(await z(`select public."${x.n}"(${x.t.map((y, i) => `$${i + 1}::${y}`).join(',')}) r`, x.t.map((y, i) => wert(y, x.a[i] || '', mit)))); gerufen++
      const m = t.match(MARKE); if (m) f.add(mit && PORTAL.includes(x.n) ? `Portal ${x.n}` : `Funktion ${x.n}: ${m[0]}`)
    } catch (e) { const m = String(e.message).match(MARKE); if (m) f.add(`Meldung ${x.n}: ${e.message}`) }
    await db.exec('rollback')
  }
  ergebnis[sub === C ? 'chef' : sub ? 'mitarbeiter' : 'fremder'] = { funde: [...f].filter((x) => !x.startsWith('Portal ')), portal: [...f].filter((x) => x.startsWith('Portal ')), gelesen, gerufen }
}
await db.close()
// Kontrolle: Die Suche findet, was da ist. Sonst hieße „nichts gefunden“ nichts
assert.ok(ergebnis.chef.funde.length >= 10, 'Suche findet auch beim Chef nichts')
assert.deepEqual(ergebnis.fremder.portal.length, PORTAL.length)
assert.ok(ergebnis.mitarbeiter.gelesen > 60 && ergebnis.mitarbeiter.gerufen > 80 && ergebnis.fremder.gerufen > 20)
assert.deepEqual(ergebnis.mitarbeiter.funde, [])
assert.deepEqual(ergebnis.fremder.funde, [])
assert.equal(ergebnis.fremder.gelesen, 0)
})
