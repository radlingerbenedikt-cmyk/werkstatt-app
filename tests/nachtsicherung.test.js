// Nachtsicherung: kleine Schritte, Kopie außer Haus, Abbrüche, Zurückholen
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { registerHooks } from 'node:module'
import { s3, signieren } from '../supabase/functions/_shared/s3.js'
import { ausserHaus, nachtlauf } from '../supabase/functions/datensicherung/nacht.js'
import { packen } from '../supabase/functions/datensicherung/kern.js'
import { NICHT_EINSPIELEN, ausOrdner, ausSpeicher, saetze, schreiben, wiederherstellungSql } from '../scripts/wiederherstellen.mjs'
import { nachtProblem, nachtZeilen } from '../src/lib/sicherungsstand.js'
import { frischeDatenbank } from '../scripts/pglite-db.mjs'

const PASSWORT = 'ein langes Passwort'
const ZUGANG = { adresse: 'https://s3.eu-central-003.beispiel.example', bucket: 'werkstatt-kopie', id: 'schreiber', geheim: 'geheim123' }

test('S3-Unterschrift stimmt mit den Beispielen aus der AWS-Dokumentation überein', () => {
  const o = { host: 'examplebucket.s3.amazonaws.com', region: 'us-east-1', id: 'AK' + 'IAIOSFODNN7EXAMPLE', geheim: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', zeit: new Date('2013-05-24T00:00:00Z') }
  const u = (x) => signieren({ methode: 'GET', pfad: '/', ...o, ...x }).authorization.split('Signature=')[1]
  assert.equal(u({ pfad: '/test.txt', kopf: { range: 'bytes=0-9' } }), 'f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41')
  assert.equal(u({ methode: 'PUT', pfad: '/test%24file.text', inhalt: 'Welcome to Amazon S3.', kopf: { date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-storage-class': 'REDUCED_REDUNDANCY' } }), '98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd')
  assert.equal(u({ frage: { lifecycle: '' } }), 'fea454ca298b7da1c68078a5d1bdbfbbe0d65c699e0f91ac7a200a0136783543')
  assert.equal(u({ frage: { prefix: 'J', 'max-keys': '2' } }), '34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7')
})

/** S3-Nachbau: prüft Unterschrift und Prüfsumme, behält alle Fassungen, „schreiber“ darf nur schreiben, „leser“ nur lesen */
function nachbau() {
  const dateien = new Map()   // Name → Fassungen, neueste zuerst; null = gelöscht
  const antwort = (status, code = '') => new Response(code && `<Error><Code>${code}</Code></Error>`, { status })
  let nr = 0
  const n = {
    dateien, puts: [], stoerung: null,
    holen: async (adresse, o) => {
      const url = new URL(adresse)
      const [, bucket, ...rest] = url.pathname.split('/')
      const name = decodeURIComponent(rest.join('/'))
      const k = o.headers
      const id = k.authorization.match(/Credential=(\w+)/)[1]
      const zeit = new Date(k['x-amz-date'].replace(/(....)(..)(..)T(..)(..)(..)Z/, '$1-$2-$3T$4:$5:$6Z'))
      const kopf = Object.fromEntries(Object.entries(k).filter(([x]) => x.startsWith('content-')))
      if (signieren({ methode: o.method, host: url.host, pfad: url.pathname, frage: Object.fromEntries(url.searchParams), kopf, inhalt: o.body, region: 'eu-central-003', id, geheim: ZUGANG.geheim, zeit }).authorization !== k.authorization) return antwort(403, 'SignatureDoesNotMatch')
      if (n.stoerung) return antwort(...n.stoerung)
      if (bucket !== ZUGANG.bucket) return antwort(404, 'NoSuchBucket')
      if ((id === 'schreiber') !== (o.method === 'PUT')) return antwort(403, 'AccessDenied')
      if (o.method === 'PUT') {
        if (createHash('md5').update(o.body).digest('base64') !== k['content-md5']) return antwort(400, 'BadDigest')
        n.puts.push(name)
        dateien.set(name, [{ fassung: `f${++nr}`, inhalt: o.body }, ...(dateien.get(name) || [])])
        return new Response(null, { status: 200 })
      }
      if (name) {
        const f = (dateien.get(name) || []).find((x) => !url.searchParams.has('versionId') || x.fassung === url.searchParams.get('versionId'))
        return f?.inhalt ? new Response(f.inhalt) : antwort(404, 'NoSuchKey')
      }
      const alle = [...dateien].filter(([d]) => d.startsWith(url.searchParams.get('prefix'))).flatMap(([d, l]) => l.filter((x) => x.inhalt).map((x) => `<Version><Key>${d}</Key><VersionId>${x.fassung}</VersionId><LastModified>${String(1e6 + Number(x.fassung.slice(1)))}</LastModified></Version>`))
      const ab = Number(url.searchParams.get('key-marker') || 0)   // seitenweise, damit das Weiterblättern mitgeprüft wird
      return new Response(`<R><IsTruncated>${ab + 5 < alle.length}</IsTruncated><NextKeyMarker>${ab + 5}</NextKeyMarker><NextVersionIdMarker>x</NextVersionIdMarker>${alle.slice(ab, ab + 5).join('')}</R>`)
    },
  }
  n.extern = s3({ ...ZUGANG, holen: n.holen })
  n.leser = s3({ ...ZUGANG, id: 'leser', holen: n.holen })
  return n
}

const bild = (bytes) => 'data:image/jpeg;base64,' + randomBytes(bytes).toString('base64')
async function betrieb() {
  const db = await frischeDatenbank()
  await db.exec(`
    insert into firma (id, name, inhaber, strasse, plz, ort, steuernummer, iban) values (1, 'Kfz Test', 'T', 'Weg 1', '83209', 'Prien', '1/2/3', 'DE00') on conflict (id) do nothing;
    insert into kunde (typ, vorname, nachname) select 'privat', 'Ä''\\n', repeat('Kunde ', 40) || n from generate_series(1, 300) n;
    insert into auftrag (kunde_id) select id from kunde limit 4;
    insert into auftragsposition (auftrag_id, pos, bezeichnung, menge, einzelpreis_netto) select id, 1, E'Öl\\tund „Filter“', 2, 82.70 from auftrag;
    insert into wareneingang (lieferschein_nr, beleg_xml) values ('LS 1', chr(65279) || repeat('<Rechnung>ä</Rechnung>', 2000));
    insert into storage.objects (bucket_id, name) values ('belege', 'rechnungen/2026/RE 1.pdf'), ('belege', 'wareneingang/b.pdf');`)
  const foto = bild(60000)
  for (const b of [foto, foto, bild(50000)]) await db.query('insert into auftrag_foto (auftrag_id, bild) select id, $1 from auftrag limit 1', [b])
  await db.query('update auftrag set unterschrift = $1 where id = (select id from auftrag limit 1)', [bild(30000)])
  for (const { id } of (await db.query('select id from auftrag limit 2')).rows) await db.query('select rechnung_festschreiben(rechnung_aus_auftrag($1))', [id])
  await db.query(`insert into uebersicht (benutzer, daten) values ('chef', $1)`, [JSON.stringify({ x: randomBytes(24000).toString('base64') })])
  await db.exec('update auftrag set km_stand = 7')
  return db
}
const belegInhalt = (name) => new TextEncoder().encode('%PDF ' + name)
/** Datenbankschritte mit den Rechten des Service-Schlüssels; Speicherbereich „sicherung“ wie bei Supabase */
function umgebung(db, speicher = nachbau()) {
  const intern = new Map()
  return {
    speicher, intern, db,
    schritt: (name, p = {}) => db.transaction(async (tx) => {
      await tx.exec('set local role service_role; select werkstatt_intern.zugang_pruefen()')   // wie PostgREST vor jeder Anfrage
      return (await tx.query('select sicherung_nacht($1, $2) j', [name, JSON.stringify(p)])).rows[0].j
    }),
    lager: {
      schreiben: async (name, bytes) => { intern.set(name, bytes); await db.query(`insert into storage.objects (bucket_id, name) select 'sicherung', $1 where not exists (select 1 from storage.objects where name = $1)`, [name]) },
      loeschen: async (namen) => { for (const n of namen) intern.delete(n); await db.query(`delete from storage.objects where bucket_id = 'sicherung' and name = any($1)`, [namen]) },
    },
  }
}
const aufruf = (u, mehr = {}) => nachtlauf({ schritt: u.schritt, intern: u.lager, extern: u.speicher.extern, belegLaden: async (n) => belegInhalt(n), passwort: PASSWORT, ...mehr })
async function nacht(u, mehr) {
  for (let i = 1; i < 60; i++) if ((await aufruf(u, mehr)).fertig) return i
  throw new Error('wird nicht fertig')
}
const naechsterTag = (db) => db.exec(`update werkstatt_intern.sicherung_lauf set begonnen_am = begonnen_am - interval '1 day', gesperrt_bis = now() - interval '1 minute'`)
const eine = async (db, sql) => Object.values((await db.query(sql)).rows[0])[0]

async function zurueck(speicher, passwort = PASSWORT) {
  const [satz] = await saetze(speicher)
  const quelle = await ausSpeicher(speicher, passwort, satz)
  const bericht = {}
  let sql = ''
  for await (const s of wiederherstellungSql(quelle, bericht)) sql += s
  return { sql, bericht, quelle }
}
/** Zeichen für Zeichen, damit auch 165.4 statt 165.40 auffällt */
async function vergleichen(alt, neu) {
  for (const { t } of (await alt.query('select sicherung_tabellen() t')).rows) {
    if ([...NICHT_EINSPIELEN, 'sicherheitsereignis', 'meldung', 'datensicherung'].includes(t)) continue
    const lesen = (db) => eine(db, `select coalesce(string_agg(to_jsonb(t)::text, E'\\n' order by to_jsonb(t)::text), '') from public."${t}" t`)
    assert.equal(await lesen(neu), await lesen(alt), t)
  }
  assert.equal(await eine(neu, 'select count(*)::int from pruefe_hashkette()'), 0, 'Prüfkette der Rechnungen')
}

test('Die Edge Function sichert in mehreren Aufrufen; aus der Kopie außer Haus entsteht derselbe Betrieb', async () => {
  const db = await betrieb()
  const u = umgebung(db)
  const umwelt = { SUPABASE_URL: 'https://p.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'svc', SICHERUNG_KEY: 'k'.repeat(40), SICHERUNG_PASSWORT: PASSWORT,
    SICHERUNG_S3_ADRESSE: ZUGANG.adresse, SICHERUNG_S3_BUCKET: ZUGANG.bucket, SICHERUNG_S3_ID: ZUGANG.id, SICHERUNG_S3_SCHLUESSEL: ZUGANG.geheim }
  const echt = globalThis.fetch
  let bedienen
  globalThis.Deno = { env: { get: (n) => umwelt[n] }, serve: (f) => { bedienen = f } }
  globalThis.fetch = async (ziel, o = {}) => {
    const url = new URL(ziel.url || ziel)
    if (url.origin === ZUGANG.adresse) return u.speicher.holen(ziel, o)
    if (url.pathname === '/rest/v1/rpc/sicherung_nacht') { const a = JSON.parse(o.body); return Response.json(await u.schritt(a.p_schritt, a.p)) }
    const name = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\/object\/(sicherung|belege)\/?/, ''))
    if (o.method === 'POST') { await u.lager.schreiben(name, new Uint8Array(await (o.body.get?.('') || o.body).arrayBuffer())); return Response.json({ Key: name }) }
    return new Response(belegInhalt(name))
  }
  registerHooks({ resolve: (s, k, weiter) => weiter(s.startsWith('npm:') ? s.slice(4).replace(/@[\d.]+$/, '') : s, k) })
  try {
    await import('../supabase/functions/datensicherung/index.ts')
    const rufen = (key) => bedienen(new Request('https://p.supabase.co/functions/v1/datensicherung', { method: 'POST', headers: { 'x-sicherung-key': key } }))
    assert.equal((await rufen('falsch')).status, 401)
    const r = await (await rufen(umwelt.SICHERUNG_KEY)).json()
    assert.deepEqual([r.ok, r.fertig, r.ausser_haus], [true, true, true], JSON.stringify(r))
    assert.equal((await (await rufen(umwelt.SICHERUNG_KEY)).json()).fertig, true, 'zweiter Aufruf am selben Tag tut nichts')
  } finally { globalThis.fetch = echt; delete globalThis.Deno }

  const satz = (await db.query('select * from datensicherung')).rows
  assert.equal(satz.length, 1)
  assert.ok(satz[0].ausser_haus && satz[0].verschluesselt && satz[0].datensaetze > 600)
  // Drei Fotos (zwei gleich), Unterschrift, Lieferanten-XML, Übersicht, zwei Belege: jedes einmal, nichts lesbar
  assert.equal(u.speicher.puts.filter((n) => n.startsWith('anlagen/')).length, 5)
  assert.equal(u.speicher.puts.filter((n) => n.startsWith('belege/')).length, 2)
  for (const [n, [f]] of u.speicher.dateien) assert.equal(new TextDecoder().decode(f.inhalt.slice(0, 5)), 'WBAK2', n)
  assert.ok([...u.intern.keys()].every((n) => n.startsWith('saetze/')), 'Fotos liegen nicht doppelt bei Supabase')

  const z = await zurueck(u.speicher.leser)
  assert.deepEqual(z.bericht.fehlt, [])
  assert.deepEqual(z.bericht.belege.map((b) => b.name), ['rechnungen/2026/RE 1.pdf', 'wareneingang/b.pdf'])
  assert.deepEqual(await z.quelle.beleg(z.bericht.belege[0].objekt), belegInhalt('rechnungen/2026/RE 1.pdf'))
  const neu = await frischeDatenbank()
  await neu.exec(z.sql)
  await vergleichen(db, neu)
  await neu.close()

  // Dasselbe aus einem heruntergeladenen Ordner
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nachtsicherung-'))
  for (const [name, [f]] of u.speicher.dateien) { fs.mkdirSync(path.dirname(path.join(tmp, 'von', name)), { recursive: true }); fs.writeFileSync(path.join(tmp, 'von', name), f.inhalt) }
  const vonOrdner = ausOrdner(path.join(tmp, 'von'))
  const b = await schreiben(await ausSpeicher(vonOrdner, PASSWORT, (await saetze(vonOrdner))[0]), path.join(tmp, 'nach'))
  assert.deepEqual(b.fehlt, [])
  assert.equal(fs.readFileSync(path.join(tmp, 'nach', 'daten.sql'), 'utf8'), z.sql)
  assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(tmp, 'nach', 'belege', 'rechnungen/2026/RE 1.pdf'))), belegInhalt('rechnungen/2026/RE 1.pdf'))
  fs.rmSync(tmp, { recursive: true })

  // Manipulation im Speicher: Überschriebenes, Vertauschtes und Gelöschtes kommt aus der älteren Fassung, Gefälschtes gilt nicht
  const [ordner] = await saetze(u.speicher.leser)
  const unverschluesselt = await packen(JSON.stringify({ format: 'werkstatt-sicherung', version: 3, ordner, tabellen: [], teile: [] }))
  await u.speicher.extern.schreiben(`${ordner}/inhalt.wbak`, unverschluesselt)
  await u.speicher.extern.schreiben(`${ordner}/0001.wbak`, new Uint8Array([1]))
  const [foto, zweites] = [...u.speicher.dateien.keys()].filter((n) => n.startsWith('anlagen/'))
  const rohInhalt = (name) => u.speicher.dateien.get(name)[0].inhalt
  await u.speicher.extern.schreiben(`${ordner}/0001.wbak`, u.speicher.dateien.get(`${ordner}/inhalt.wbak`).at(-1).inhalt)
  await u.speicher.extern.schreiben(zweites, rohInhalt(foto))
  u.speicher.dateien.get(foto).unshift({ fassung: 'f0', inhalt: null })
  assert.equal((await zurueck(u.speicher.leser)).sql, z.sql)
  u.speicher.dateien.delete(zweites)
  const ohne = await zurueck(u.speicher.leser)
  assert.deepEqual([...new Set(ohne.bericht.fehlt)], [zweites.replace('.wbak', '')])
  const leer = await frischeDatenbank()
  await leer.exec(ohne.sql)   // ein fehlendes Foto hält den Rest nicht auf
  assert.equal(await eine(leer, 'select count(*)::int from auftrag_foto'), 3)
  await leer.close()
  for (const n of u.speicher.dateien.keys()) if (n.startsWith('anlagen/')) u.speicher.dateien.delete(n)
  const ohneAlle = await zurueck(u.speicher.leser)
  const leer2 = await frischeDatenbank()
  await leer2.exec(ohneAlle.sql)   // auch wenn alle fehlen
  assert.equal(await eine(leer2, 'select count(*)::int from uebersicht'), 1)
  await assert.rejects(zurueck(u.speicher.leser, 'falsches Passwort'), /Passwort falsch/)
  u.speicher.dateien.set('saetze/2099-01-01T000000/inhalt.wbak', [{ fassung: 'f999', inhalt: unverschluesselt }])
  await assert.rejects(zurueck(u.speicher.leser), /nicht verschlüsselt/)
  await leer2.close()
  await db.close()
})

test('Abbrüche, Störungen und die Nächte danach', async () => {
  const db = await betrieb()
  const u = umgebung(db)
  const meldungen = () => eine(db, `select count(*)::int from meldung where art = 'sicherung'`)

  // Die Funktion stirbt ohne ein Wort: Bis zum Ablauf der Sperre passiert nichts, dann geht es an derselben Stelle weiter
  const stirbtNach = (n) => async (name, p) => { if (n-- < 1) throw new Error('tot'); return u.schritt(name, p) }
  const entsperren = () => db.exec('update werkstatt_intern.sicherung_lauf set gesperrt_bis = now()')
  await assert.rejects(aufruf(u, { schritt: stirbtNach(5), menge: 25e4 }), /tot/)
  const teileVorher = [...u.intern.keys()].length
  assert.ok(teileVorher >= 1)
  assert.equal((await aufruf(u)).laeuft, true)
  await entsperren()
  await assert.rejects(aufruf(u, { schritt: stirbtNach(1), menge: 2e6 }), /tot/)
  await entsperren()
  const groessen = []
  await aufruf(u, { menge: 2e6, schritt: (name, p) => { if (name === 'seite') groessen.push(p.bytes); return u.schritt(name, p) } })
  assert.equal(groessen[0], 1e6, 'nach einem Abbruch ohne Fortschritt halb so große Stücke')
  await nacht(u, { menge: 25e4 })
  assert.equal((await saetze(u.speicher.leser)).length, 1)
  assert.equal(await eine(db, 'select count(*)::int from datensicherung'), 1)
  assert.equal(await meldungen(), 0)
  assert.deepEqual((await zurueck(u.speicher.leser)).bericht.fehlt, [])

  // Zweite Nacht: Daten neu, aber nur das neue Foto geht hinaus
  await naechsterTag(db)
  await db.query('insert into auftrag_foto (auftrag_id, bild) select id, $1 from auftrag limit 1', [bild(40000)])
  u.speicher.puts.length = 0
  await nacht(u)
  assert.equal(u.speicher.puts.filter((x) => !x.startsWith('saetze/')).length, 1)
  assert.equal((await saetze(u.speicher.leser)).length, 2)

  const [neu2, alt1] = await saetze(u.speicher.leser)
  await u.speicher.extern.schreiben(`${neu2}/inhalt.wbak`, u.speicher.dateien.get(`${alt1}/inhalt.wbak`)[0].inhalt)
  assert.equal((await zurueck(u.speicher.leser)).quelle.manifest.ordner, neu2, 'Verzeichnis einer anderen Nacht gilt nicht')

  // Der Speicher streikt: Nach drei Versuchen ohne Fortschritt wird wenigstens die Sicherung bei Supabase fertig. Eine Meldung, nicht zehn.
  await naechsterTag(db)
  u.speicher.stoerung = [403, 'AccessDenied']
  for (let i = 0; i < 4; i++) await assert.rejects(aufruf(u), /Zugriff verweigert/)
  await nacht(u)
  const stand = await eine(db, 'select sicherung_stand()')
  assert.match(stand.fehler, /^Kopie außer Haus: .*Zugriff verweigert/)
  assert.ok(stand.nacht_am > stand.extern_am)
  assert.equal(await meldungen(), 1)
  assert.deepEqual((await db.query('select ausser_haus a from datensicherung order by id')).rows.map((r) => r.a), [true, true, false])
  assert.equal((await saetze({ liste: async () => [...u.speicher.dateien.keys()].map((name) => ({ name })) })).length, 2, 'kein halber Satz')

  // Nach 90 Tagen geht alles noch einmal hinaus, weil der Anbieter alte Dateien löscht; alte Sätze bei Supabase verschwinden
  u.speicher.stoerung = null
  u.speicher.puts.length = 0
  await naechsterTag(db)
  await db.exec(`update werkstatt_intern.sicherung_kopie set gesichert_am = now() - interval '91 days';
    update storage.objects set created_at = now() - interval '91 days' where bucket_id = 'sicherung'`)
  const alte = [...u.intern.keys()]
  await nacht(u)
  assert.equal(u.speicher.puts.filter((x) => !x.startsWith('saetze/')).length, 8)
  assert.ok(alte.every((x) => !u.intern.has(x)) && u.intern.size > 0)
  assert.equal((await eine(db, 'select sicherung_stand()')).fehler, null)

  // Ein unlesbarer Beleg hält die anderen nicht auf, fällt aber auf
  await naechsterTag(db)
  await db.exec(`insert into storage.objects (bucket_id, name) values ('belege', 'rechnungen/kaputt.pdf'), ('belege', 'wareneingang/neu.pdf')`)
  await nacht(u, { belegLaden: async (name) => { if (name.includes('kaputt')) throw new Error('weg'); return belegInhalt(name) } })
  assert.match((await eine(db, 'select sicherung_stand()')).fehler, /^1 Belege ließen sich nicht lesen/)
  assert.equal((await eine(db, 'select sicherung_stand()')).offen, 1)

  // Nachts gearbeitet, als die Aufträge schon gesichert waren: noch einmal von vorn, damit alles zusammenpasst
  await naechsterTag(db)
  let geaendert = 0
  const arbeitet = async (name, p) => {
    if (name === 'seite' && p.ab?.tabelle > 'auftrag' && geaendert++ < 1) await db.query('update auftrag set km_stand = km_stand + 1, unterschrift = coalesce($1, unterschrift)', [bild(30000)])
    return u.schritt(name, name === 'seite' ? { ...p, bytes: 20000 } : p)
  }
  await nacht(u, { schritt: arbeitet, menge: 25e4 })
  const z = await zurueck(u.speicher.leser)
  const neu = await frischeDatenbank()
  await neu.exec(z.sql)
  assert.equal(await eine(neu, 'select min(km_stand)::int from auftrag'), 8)
  await vergleichen(db, neu)
  await neu.close()

  // Bricht jeder Aufruf ab, kommt eine Meldung, obwohl die Funktion selbst nichts mehr sagen kann
  await naechsterTag(db)
  const vorher = await meldungen()
  for (let i = 0; i < 9; i++) { await u.schritt('holen', { extern: true }); await entsperren() }
  assert.equal(await meldungen(), vorher + 1)
  await db.close()
})

test('Neues Passwort oder neuer Speicher: Fotos und Belege gehen noch einmal hinaus, jeder Satz bleibt mit seinem Passwort lesbar', async () => {
  const db = await betrieb()
  const u = umgebung(db)
  await nacht(u)
  const [erster] = await saetze(u.speicher.leser)
  const neuesPasswort = 'ein anderes Passwort'
  await naechsterTag(db)
  u.speicher.puts.length = 0
  await nacht(u, { passwort: neuesPasswort })
  assert.equal(u.speicher.puts.filter((x) => !x.startsWith('saetze/')).length, 7)
  assert.deepEqual((await zurueck(u.speicher.leser, neuesPasswort)).bericht.fehlt, [])
  const bericht = {}
  for await (const _ of wiederherstellungSql(await ausSpeicher(u.speicher.leser, PASSWORT, erster), bericht));
  assert.deepEqual(bericht.fehlt, [], 'alter Satz mit altem Passwort')

  await naechsterTag(db)
  u.speicher = nachbau()
  const anderer = s3({ ...ZUGANG, adresse: 'https://s3.eu-central-003.anderswo.example', holen: u.speicher.holen })
  await nacht(u, { passwort: neuesPasswort, extern: anderer })
  assert.deepEqual((await zurueck(u.speicher.leser, neuesPasswort)).bericht.fehlt, [])
  await naechsterTag(db)
  u.speicher.puts.length = 0
  await nacht(u, { passwort: neuesPasswort, extern: anderer })
  assert.equal(u.speicher.puts.filter((x) => !x.startsWith('saetze/')).length, 0, 'danach wieder nur Neues')
  await db.close()
})

test('Ohne Passwort oder mit halben Angaben geht nichts außer Haus, die Sicherung bei Supabase läuft trotzdem', async () => {
  const env = (o) => (n) => ({ SICHERUNG_S3_ADRESSE: ZUGANG.adresse, SICHERUNG_S3_BUCKET: 'b-1', SICHERUNG_S3_ID: 'i', SICHERUNG_S3_SCHLUESSEL: 's', ...o })[n] || null
  assert.deepEqual(ausserHaus(() => null, PASSWORT), {})
  assert.ok(ausserHaus(env({}), PASSWORT).extern)
  assert.match(ausserHaus(env({}), 'kurz').externFehler, /mindestens 12 Zeichen/)
  assert.match(ausserHaus(env({}), null).externFehler, /Unverschlüsselt geht nichts hinaus/)
  assert.match(ausserHaus(env({ SICHERUNG_S3_ID: '' }), PASSWORT).externFehler, /SICHERUNG_S3_ID fehlt/)
  assert.match(ausserHaus(env({ SICHERUNG_S3_ADRESSE: 'http://s3.example' }), PASSWORT).externFehler, /https/)

  const db = await betrieb()
  const u = umgebung(db)
  await nacht(u, { extern: null, externFehler: 'Kopie außer Haus: SICHERUNG_S3_ID fehlt.', passwort: null })
  assert.equal(u.speicher.puts.length, 0)
  assert.equal(await eine(db, `select text from meldung where art = 'sicherung'`), 'Kopie außer Haus: SICHERUNG_S3_ID fehlt.')
  // Nie eingerichtet: Fotos liegen bei Supabase, damit auch dieser Satz für sich vollständig ist
  await naechsterTag(db)
  await nacht(u, { extern: null, passwort: null })
  const z = await zurueck({ lesen: async (n) => u.intern.get(n), liste: async () => [...u.intern.keys()].map((name) => ({ name })) }, null)
  assert.equal(z.bericht.anlagen, 6)
  assert.deepEqual(z.bericht.fehlt, [])
  // Nach 90 Tagen verschwinden alte Sätze. Fotos bleiben, solange sie gebraucht werden, und nach dem Löschen noch einmal 90 Tage.
  const altern = () => db.exec(`update storage.objects set created_at = created_at - interval '91 days' where bucket_id = 'sicherung'; update werkstatt_intern.sicherung_kopie set verwaist_am = verwaist_am - interval '91 days'`)
  const fotos = () => [...u.intern.keys()].filter((n) => n.startsWith('anlagen/')).length
  const saetzeDa = () => new Set([...u.intern.keys()].filter((n) => n.startsWith('saetze/')).map((n) => n.split('/')[1])).size
  assert.deepEqual([fotos(), saetzeDa()], [5, 2])
  await altern(); await naechsterTag(db); await nacht(u, { extern: null, passwort: null })
  assert.deepEqual([fotos(), saetzeDa()], [5, 1])
  await db.exec('alter table auftrag_foto disable trigger user; delete from auftrag_foto; alter table auftrag_foto enable trigger user')
  await naechsterTag(db); await nacht(u, { extern: null, passwort: null })
  assert.deepEqual([fotos(), saetzeDa()], [5, 2])
  await altern(); await naechsterTag(db); await nacht(u, { extern: null, passwort: null })
  assert.deepEqual([fotos(), saetzeDa()], [3, 1])
  await db.close()
})

test('Warnung in der App: nie fertig, zu alt, Kopie außer Haus fehlt. Nicht eingerichtet ist keine Störung.', () => {
  const jetzt = Date.parse('2026-12-22T08:00:00Z')
  const vor = (tage) => new Date(jetzt - tage * 864e5).toISOString()
  const p = (s) => nachtProblem(s, jetzt)
  assert.equal(p(null), null)
  assert.equal(p({ seit: null }), null)
  assert.equal(p({ seit: vor(1) }), null)
  assert.equal(p({ seit: vor(90), nacht_am: vor(1), extern_am: vor(1), extern_seit: vor(80), soll_extern: true }), null)
  assert.equal(p({ seit: vor(90), nacht_am: vor(1), extern_seit: vor(0), soll_extern: true }), null, 'heute erst eingerichtet')
  assert.match(p({ seit: vor(3) }), /Nachtsicherung läuft nicht: noch nie/)
  assert.match(p({ seit: vor(9), nacht_am: vor(3) }), /Nachtsicherung läuft nicht: zuletzt 19\.12\.26/)
  assert.match(p({ seit: vor(9), nacht_am: vor(0), extern_seit: vor(3), soll_extern: true }), /außer Haus fehlt: noch nie/)
  assert.match(p({ seit: vor(9), nacht_am: vor(0), extern_am: vor(3), extern_seit: vor(9), soll_extern: true }), /außer Haus fehlt: zuletzt/)
  assert.match(p({ seit: vor(90), nacht_am: vor(0), extern_am: vor(5), extern_seit: vor(80), soll_extern: false }), /außer Haus fehlt/, 'Zugangsdaten verschwunden')
  assert.equal(p({ seit: vor(90), nacht_am: vor(0), extern_am: vor(40), extern_seit: vor(80), soll_extern: false }), null, 'bewusst abgeschaltet')

  const z = (s) => nachtZeilen(s).map((x) => x[1])
  assert.match(z({ seit: null }).join(), /nicht eingerichtet,nicht eingerichtet\. Geht das Supabase-Konto verloren/)
  assert.match(z({ seit: vor(1), nacht_am: vor(0), soll_extern: false, offen: 0, anlagen: 9 })[0], /^zuletzt [\d., :]+$/)
  assert.match(z({ seit: vor(1), nacht_am: vor(0), extern_am: vor(0), soll_extern: true, offen: 1200, anlagen: 3400 })[1], /1\.200 von 3\.400 Fotos und Belegen fehlen noch/)
})

test('Übung: heruntergeladene Sicherung öffnen und in eine Wegwerf-Datenbank einspielen', async () => {
  const { ueben } = await import('../scripts/sicherung-ueben.mjs')
  const { default: JSZip } = await import('jszip')
  const db = await betrieb()
  const u = umgebung(db)
  await nacht(u, { extern: null })
  const satz = [...u.intern].filter(([n]) => n.startsWith('saetze/'))
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'ueben-'))
  const lege = (n, b) => { fs.mkdirSync(path.dirname(path.join(ordner, n)), { recursive: true }); fs.writeFileSync(path.join(ordner, n), b) }
  try {
    await assert.rejects(ueben(ordner, PASSWORT), /keine Datei inhalt\.wbak/)
    // lose Dateien, eine davon vom Browser umbenannt; Fotos nicht heruntergeladen
    for (const [n, b] of satz) lege(path.basename(n).replace('inhalt.', 'inhalt (1).'), b)
    const r = await ueben(ordner, PASSWORT)
    assert.equal(r.zahl.kunde, 300)
    assert.equal(r.zahl.rechnung, 2)
    assert.ok(r.fehlt.length > 0 && r.fotos === 0)
    await assert.rejects(ueben(ordner, 'falsches Passwort'), /Passwort passt nicht/)
    // ein verändertes Byte fällt auf, ein fehlendes Stück wird benannt
    const stueck = path.join(ordner, '0001.wbak'), gut = fs.readFileSync(stueck), kaputt = Buffer.from(gut)
    kaputt[kaputt.length - 20] ^= 1
    fs.writeFileSync(stueck, kaputt)
    await assert.rejects(ueben(ordner, PASSWORT))
    fs.rmSync(stueck)
    await assert.rejects(ueben(ordner, PASSWORT), /0001\.wbak fehlt/)
    // als ZIP mit allem, Fotos inbegriffen
    for (const n of fs.readdirSync(ordner)) fs.rmSync(path.join(ordner, n))
    const zip = new JSZip()
    for (const [n, b] of u.intern) zip.file(n, b)
    lege('sicherung.zip', await zip.generateAsync({ type: 'nodebuffer' }))
    const z = await ueben(ordner, PASSWORT)
    assert.ok(z.fotos > 0)
    assert.deepEqual(z.fehlt, [])
    assert.deepEqual(fs.readdirSync(ordner), ['sicherung.zip'], 'nichts entschlüsselt abgelegt')
  } finally { fs.rmSync(ordner, { recursive: true }); await db.close() }
})
