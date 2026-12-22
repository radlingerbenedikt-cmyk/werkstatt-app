// Datensicherung: vollständig lesen, verschlüsseln, zurückspielen
import test from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { belegeMitSupabase, entschluesseln, geheimschluessel, seiteMitSupabase, sicherungErstellen, sicherungPruefen, verschluesseln } from '../supabase/functions/datensicherung/kern.js'
import { NICHT_EINSPIELEN, ausZip, belegPfad, wiederherstellungSql } from '../scripts/wiederherstellen.mjs'
import { frischeDatenbank } from '../scripts/pglite-db.mjs'

/** supabase.rpc mit angemeldetem Chef; kleine Seiten, damit auch mitten in Tabellen geblättert wird */
const alsChef = async (db, bytes) => {
  await db.exec(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000076a1', 'chef@example.org');
    insert into mitarbeiter_zugang (user_id, email, rolle) values ('00000000-0000-0000-0000-0000000076a1', 'chef@example.org', 'chef') on conflict (user_id) do update set rolle = 'chef';
    select set_config('request.jwt.claims', format('{"sub":"00000000-0000-0000-0000-0000000076a1","role":"authenticated","aal":"aal1","amr":[{"method":"password","timestamp":%s}]}', extract(epoch from now())::bigint), false)`)
  return { rpc: async (f, { p_ab }) => ({ data: (await db.query(`select ${f}($1, $2) j`, [p_ab && JSON.stringify(p_ab), bytes])).rows[0].j, error: null }) }
}
const alles = async (stuecke) => { let s = ''; for await (const x of stuecke) s += x; return s }

test('Sichern und Zurückspielen ergibt dieselben Daten, Zeichen für Zeichen', async () => {
  const alt = await frischeDatenbank()
  const neu = await frischeDatenbank()
  await alt.exec(`
    insert into firma (id, name, inhaber, strasse, plz, ort, steuernummer, iban) values (1, 'Test ''GmbH'' \\ $$', 'T', 'Weg 1', '83209', 'Prien', '1/2/3', 'DE00') on conflict (id) do update set name = excluded.name;
    insert into kunde (typ, vorname, nachname) select 'privat', 'Ä''\\n', 'Kunde ' || n from generate_series(1, 25) n;
    insert into nachricht (kanal, kunde_id, von, autor, text) select 'kunde', id, 'kunde', 'x', E'Zeile 1\\nZeile 2;\\t-- ''$$' from kunde;
    insert into auftrag (kunde_id) select id from kunde limit 3;
    insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) select id, 1, 'Öl', 2, 82.70 from auftrag;
    select rechnung_festschreiben(rechnung_aus_auftrag(id)) from auftrag;`)
  const s = await sicherungErstellen({ seite: seiteMitSupabase(await alsChef(alt, 1500)), JSZip, passwort: 'ein langes Passwort',
    dateien: { liste: async () => ['rechnungen/a.pdf'], laden: async () => new Uint8Array([1, 2, 3]) } })
  const p = await sicherungPruefen({ bytes: s.bytes, passwort: 'ein langes Passwort', JSZip })
  assert.equal(p.ok, true, p.fehler.join())
  assert.equal(p.manifest.tabellen.find((t) => t.name === 'kunde').datensaetze, 25)
  assert.match(await p.zip.file('daten/rechnung.json').async('string'), /165\.40/, 'Die Null hinter dem Komma gehört zur Prüfsumme der Rechnung')
  const sql = await alles(wiederherstellungSql(ausZip(p), {}, 10))
  await neu.exec(sql)
  const namen = (await alt.query('select sicherung_tabellen() t')).rows.map((x) => x.t)
  assert.deepEqual(p.manifest.tabellen.map((t) => t.name), namen)
  for (const t of namen.filter((t) => !NICHT_EINSPIELEN.includes(t) && t !== 'sicherheitsereignis')) {
    const lesen = async (db) => (await db.query(`select string_agg(to_jsonb(t)::text, E'\\n' order by to_jsonb(t)::text) j from public."${t}" t where to_jsonb(t) ->> 'art' is distinct from 'sicherheit'`)).rows[0].j
    assert.equal(await lesen(neu), await lesen(alt), t)
  }
  assert.equal((await neu.query('select count(*)::int n from rechnung where rechnungsnr is not null')).rows[0].n, 3)
  assert.deepEqual((await neu.query('select * from pruefe_hashkette()')).rows, [], 'Prüfkette der Rechnungen')
  assert.equal((await neu.query(`select count(*)::int n from sicherheitsereignis where art = 'wiederherstellung' and wichtig`)).rows[0].n, 1)
  const alarme = async (db) => (await db.query(`select count(*)::int n from meldung where art = 'sicherheit'`)).rows[0].n
  assert.equal(await alarme(neu), await alarme(alt) + 1, 'Chef wird benachrichtigt')
  // Danach geht es normal weiter: neue Nummern, Protokoll wieder unveränderbar, zweites Einspielen abgelehnt
  await neu.exec(`insert into kunde (typ, nachname) values ('privat', 'Neu')`)
  await assert.rejects(neu.exec(`update audit_log set tabelle = 'x'`))
  await assert.rejects(neu.exec(sql), /enthält schon Daten/)
  await alt.close()
  await neu.close()
})

test('Sicherungen vor Migration 076 lassen sich weiter zurückspielen', async () => {
  const zip = new JSZip().file('daten/kunde.json', JSON.stringify([{ id: 1, nachname: "O'Neil" }, { id: 2 }]))
  const sql = await alles(wiederherstellungSql(ausZip({ manifest: { version: 1, erstellt_am: '2026-12-01T00:00:00Z', tabellen: [{ name: 'kunde', datensaetze: 2 }] }, zip })))
  assert.ok(sql.includes(`[{"id":1,"nachname":"O''Neil"},{"id":2}]`))
  assert.match(sql, /anzahl\('kunde', 2\)/)
})

test('Fehlt die Migration, sagt die App das; andere Fehler brechen die Sicherung ab', async () => {
  const sb = (error) => ({ rpc: async () => ({ data: null, error }) })
  await assert.rejects(seiteMitSupabase(sb({ code: 'PGRST202', message: 'x' }))(null), /zuerst Migration 076/)
  await assert.rejects(seiteMitSupabase(sb({ code: '57014', message: 'zu langsam' }))(null), /zu langsam/)
})

test('Beschädigte oder fehlende Belege fallen auf', async () => {
  const machen = (inhalt) => sicherungErstellen({ seite: async () => ({ text: '', weiter: null }), JSZip, dateien: { liste: async () => Object.keys(inhalt), laden: async (n) => inhalt[n] } })
  const voll = await machen({ 'a.pdf': new Uint8Array([1]), 'b.pdf': new Uint8Array([1]) })
  const anders = await JSZip.loadAsync((await machen({ 'a.pdf': new Uint8Array([2]) })).bytes)
  anders.file('manifest.json', JSON.stringify(voll.manifest))
  const p = await sicherungPruefen({ bytes: await anders.generateAsync({ type: 'uint8array' }), JSZip })
  assert.deepEqual(p.fehler, ['a.pdf: Prüfsumme stimmt nicht', 'b.pdf: Datei fehlt'])
})

test('Belege werden aus allen Unterordnern geholt', async () => {
  const baum = { '': [{ name: 'rechnungen', id: null }], rechnungen: [{ name: '1.pdf', id: 'x' }, { name: '2.pdf', id: 'y' }, { name: '2026', id: null }], 'rechnungen/2026': [{ name: '3.pdf', id: 'z' }] }
  const sb = { storage: { from: () => ({ list: async (p, { offset }) => ({ data: baum[p].slice(offset, offset + 1) }), download: async () => ({ data: null, error: { message: 'weg' } }) }) } }
  assert.deepEqual(await belegeMitSupabase(sb).liste(), ['rechnungen/1.pdf', 'rechnungen/2.pdf', 'rechnungen/2026/3.pdf'])
  await assert.rejects(belegeMitSupabase(sb).laden('x'), /weg/)
})

test('Belege können nicht aus dem Zielordner ausbrechen', () => {
  assert.ok(belegPfad('/tmp/z', 'rechnungen/a.pdf').endsWith('/z/rechnungen/a.pdf'))
  for (const n of ['../a', 'x/../../a', '/etc/passwd', 'a\\b', '', '.']) assert.throws(() => belegPfad('/tmp/z', n), /Ungültig/, n)
})

test('Alte verschlüsselte Sicherungen (WBAK1) bleiben lesbar', async () => {
  const salt = new Uint8Array(16)
  const iv = new Uint8Array(12)
  const b = await crypto.subtle.importKey('raw', new TextEncoder().encode('alt'), 'PBKDF2', false, ['deriveKey'])
  const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, b, { name: 'AES-GCM', length: 256 }, false, ['encrypt'])
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new Uint8Array([7])))
  assert.deepEqual([...await entschluesseln(new Uint8Array([...new TextEncoder().encode('WBAK1\n'), ...salt, ...iv, ...ct]), 'alt')], [7])
  const neu = await verschluesseln(new Uint8Array([8]), await geheimschluessel('neu'))
  assert.deepEqual([...await entschluesseln(neu, 'neu')], [8])
  await assert.rejects(entschluesseln(neu, 'falsch'), /Passwort falsch/)
})
