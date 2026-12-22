// Datensicherung: vollständig lesen, verschlüsseln, zurückspielen
import test from 'node:test'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { SCHLUESSEL, belegeMitSupabase, entschluesseln, ladenMitSupabase, sicherungErstellen, sicherungPruefen, verschluesseln } from '../supabase/functions/datensicherung/kern.js'
import { NICHT_EINSPIELEN, belegPfad, wiederherstellungSql } from '../scripts/wiederherstellen.mjs'
import { frischeDatenbank } from '../scripts/pglite-db.mjs'

/** Kleiner Ersatz für supabase-js: höchstens `max` Zeilen je Anfrage, wie „Max rows“ in Supabase */
const alsSupabase = (db, max = 1000) => ({ from: (t) => ({ select: () => {
  const o = [], w = [], p = []
  return {
    order(s) { o.push(`"${s}"`); return this },
    gt(s, v) { p.push(v); w.push(`"${s}" > $${p.length}`); return this },
    async range(von, bis) {
      const r = await db.query(`select to_jsonb(t) j from public."${t}" t ${w.length ? `where ${w.join(' and ')}` : ''} order by ${o.join() || 'random()'} limit ${Math.min(max, bis - von + 1)} offset ${von}`, p)
      return { data: r.rows.map((x) => x.j), error: null }
    },
  }
} }) })
const tabellen = async (db) => (await db.query('select sicherung_tabellen() t')).rows.map((x) => x.t)

test('Schlüsselspalten der Sicherung passen zur Datenbank', async () => {
  const db = await frischeDatenbank()
  const { rows } = await db.query(`select o.conrelid::regclass::text t, array(select a.attname::text from unnest(o.conkey) with ordinality x(n, i) join pg_attribute a on a.attrelid = o.conrelid and a.attnum = x.n order by i) s
    from pg_constraint o join pg_class c on c.oid = o.conrelid where o.contype = 'p' and c.relnamespace = 'public'::regnamespace and c.relkind = 'r'`)
  assert.deepEqual(Object.fromEntries(rows.filter((r) => r.s.join() !== 'id').map((r) => [r.t, r.s])), SCHLUESSEL)
  assert.equal(rows.length, (await tabellen(db)).length, 'jede Tabelle braucht einen Schlüssel')
  await db.close()
})

test('Sichern und Zurückspielen ergibt dieselben Daten', async () => {
  const alt = await frischeDatenbank()
  const neu = await frischeDatenbank()
  await alt.exec(`
    insert into firma (id, name) values (1, 'Test ''GmbH'' \\ $$') on conflict (id) do update set name = excluded.name;
    insert into kunde (typ, vorname, nachname) select 'privat', 'Ä''\\n', 'Kunde ' || n from generate_series(1, 25) n;
    insert into nachricht (kanal, kunde_id, von, autor, text) select 'kunde', id, 'kunde', 'x', E'Zeile 1\\nZeile 2; -- ''$$' from kunde;`)
  const namen = await tabellen(alt)
  const s = await sicherungErstellen({ tabellen: namen, laden: ladenMitSupabase(alsSupabase(alt, 7)), JSZip, passwort: 'ein langes Passwort',
    dateien: { liste: async () => ['rechnungen/a.pdf'], laden: async () => new Uint8Array([1, 2, 3]) } })
  const p = await sicherungPruefen({ bytes: s.bytes, passwort: 'ein langes Passwort', JSZip })
  assert.equal(p.ok, true, p.fehler.join())
  assert.equal(p.manifest.tabellen.find((t) => t.name === 'kunde').datensaetze, 25)
  const sql = await wiederherstellungSql(p, 10)
  await neu.exec(sql)
  for (const t of namen.filter((t) => !NICHT_EINSPIELEN.includes(t) && t !== 'sicherheitsereignis')) {
    const lesen = async (db) => JSON.stringify((await db.query(`select to_jsonb(t) j from public."${t}" t where to_jsonb(t) ->> 'art' is distinct from 'sicherheit' order by to_jsonb(t)::text`)).rows)
    assert.equal(await lesen(neu), await lesen(alt), t)
  }
  assert.equal((await neu.query(`select count(*)::int n from sicherheitsereignis where art = 'wiederherstellung' and wichtig`)).rows[0].n, 1)
  assert.equal((await neu.query(`select count(*)::int n from meldung where art = 'sicherheit'`)).rows[0].n, 1, 'Chef wird benachrichtigt')
  // Danach geht es normal weiter: neue Nummern, Protokoll wieder unveränderbar, zweites Einspielen abgelehnt
  await neu.exec(`insert into kunde (typ, nachname) values ('privat', 'Neu')`)
  await assert.rejects(neu.exec(`update audit_log set tabelle = 'x'`))
  await assert.rejects(neu.exec(sql), /enthält schon Daten/)
  await alt.close()
  await neu.close()
})

test('Beschädigte oder fehlende Belege fallen auf', async () => {
  const machen = (inhalt) => sicherungErstellen({ tabellen: [], laden: async () => [], JSZip, dateien: { liste: async () => Object.keys(inhalt), laden: async (n) => inhalt[n] } })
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
  const neu = await verschluesseln(new Uint8Array([8]), 'neu')
  assert.deepEqual([...await entschluesseln(neu, 'neu')], [8])
  await assert.rejects(entschluesseln(neu, 'falsch'), /Passwort falsch/)
})
