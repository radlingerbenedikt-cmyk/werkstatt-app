// Datenschutz: Jedes Textfeld aller Tabellen, die an einem Kunden, Auto oder Auftrag hängen, bekommt eine eigene Marke.
// Dann muss die Auskunft alles nennen, und nach Löschen und Fristen darf nur Erlaubtes übrig sein. Neue Tabellen und Felder prüft das von selbst mit.
import test from 'node:test'
import assert from 'node:assert/strict'
import { frischeDatenbank } from '../scripts/pglite-db.mjs'
import { auskunftAbschnitte } from '../src/lib/datenschutz.js'

// Nicht in der Auskunft: Namen von Mitarbeitern, interne Kennungen, Angaben über den Unfallgegner, Bilder (ihre Zahl steht da)
const NICHT_IN_AUSKUNFT = /\.(erstellt_von|erfasst_von|gesendet_von|gesendet_an|zustaendig|autor|bild|vorlage_id|nachricht_id|bezug|fehler|sammelrechnung_nr|gegner_name|gegner_kennzeichen)$/
const BILD = /\.(unterschrift|rueckgabe_unterschrift)$/   // im PDF steht „als Bild gespeichert“
// Ohne Kennzeichen, Fahrgestellnummer und Namen kein Bezug zum Menschen mehr
const DARF_BLEIBEN = [/^(kunde\.(kundennr|land)|fahrzeug\.(marke|modell|motorcode|kraftstoff)|auftragsposition\.|reifeneinlagerung\.|betriebsstoff\.|fahrzeugtechnik\.|technikarchiv\.|wartungsintervall\.|angebot\.)/,
  /^auftrag\.(auftragsnr|berater|mechaniker|quelle|schluessel_fach)$/, /^auftrag_zeit\.arbeit$/, /^freigabe\.text$/, /^bestellung\.nr$/, /^ticket\.zustaendig$/, /^leihvertrag\.(nummer|bedingungen|ausgabe_schaeden|rueckgabe_schaeden)$/,
  /^hu_pruefung\.(bericht_nr|pruefart|pruefstelle|sammelrechnung_nr)$/, /^rechnung_versand\.nachricht_id$/, /\.(erstellt_von|erfasst_von|gesendet_von|gesendet_an)$/]

test('Datenschutz: Auskunft vollständig, nach Löschen und Fristen bleibt nichts Persönliches', async () => {
  const db = await frischeDatenbank(), q = async (s, p) => (await db.query(s, p)).rows
  await db.exec(`insert into firma (id,name) values (1,'F') on conflict do nothing; insert into auth.users(id,email) values ('00000000-0000-0000-0000-0000000000c1','c@example.org'); delete from mitarbeiter_zugang; insert into mitarbeiter_zugang(user_id,email,rolle) values ('00000000-0000-0000-0000-0000000000c1','c@example.org','chef')`)
  const spalten = async (t) => q(`select column_name c, data_type d, udt_name u, is_nullable n, column_default def, is_generated g from information_schema.columns where table_schema='public' and table_name=$1`, [t])
  const fk = await q(`select c.conrelid::regclass::text t, a.attname s, c.confrelid::regclass::text z from pg_constraint c join pg_attribute a on a.attrelid=c.conrelid and a.attnum=c.conkey[1] where contype='f'`)
  const id = { kunde: null, fahrzeug: null, auftrag: null }, marken = {}
  const audit = (await q(`select distinct tgrelid::regclass::text t from pg_trigger t join pg_proc p on p.oid=tgfoid where p.proname='trg_audit'`)).map((x) => x.t)
  let n = 0
  async function anlegen(t, fest = {}) {
    const w = { ...fest }
    for (const f of fk.filter((x) => x.t === t && id[x.z] && !(x.s in w))) w[f.s] = id[f.z]
    const sp = await spalten(t)
    const ein = async (o) => { const k = Object.keys(o); return (await q(`insert into ${t} (${k.join(',')}) values (${k.map((_, i) => '$' + (i + 1)).join(',')}) returning *`, Object.values(o)))[0] }
    let zeile
    for (let v = 0; v < 25; v++) { try { zeile = await ein(w); break } catch (e) {
      const m = /null value in column "(\w+)"/.exec(e.message); if (!m) { return { t, fehler: e.message } }
      const c = sp.find((x) => x.c === m[1]); w[m[1]] = c.d === 'jsonb' ? '[]' : /int|numeric/.test(c.d) ? 1 : /date|time/.test(c.d) ? '2026-12-01' : c.d === 'uuid' ? null : 'x'
      if (w[m[1]] === null) return { t, fehler: 'braucht ' + m[1] } } }
    if (!zeile) return { t, fehler: '?' }
    // jetzt jedes Textfeld einzeln markieren
    const pk = zeile.id !== undefined ? 'id' : Object.keys(fest)[0] || Object.keys(zeile)[0]
    await db.exec('set session_replication_role = replica')
    for (const c of sp) if (['text'].includes(c.d) && c.g === 'NEVER' && !/portal_token/.test(c.c)) {
      const m = `Q${String(++n).padStart(4, '0')}Z`
      for (const x of [m, m + '@example.org', `data:image/png;base64,${m}`]) { try { await q(`update ${t} set ${c.c}=$1 where ${pk}=$2`, [x, zeile[pk]]); marken[m] = `${t}.${c.c}`; break } catch {} }
    }
    await db.exec('set session_replication_role = origin')
    if (audit.includes(t)) { const j = (await q(`select to_jsonb(zz) j from ${t} zz where ${pk}=$1`, [zeile[pk]]))[0].j; await q(`insert into audit_log(tabelle,datensatz_id,aktion,neu) values ($1,$2,'INSERT',$3)`, [t, String(zeile[pk]), JSON.stringify(j)]) }
    return { t, zeile }
  }
  const probl = []
  for (const [t, fest] of [['kunde', { typ: 'privat', nachname: 'x' }], ['fahrzeug', { kennzeichen: 'RO-Q 1' }], ['auftrag', { status: 'storniert' }]]) { const r = await anlegen(t, fest); if (r.fehler) throw new Error(t + r.fehler); id[t] = r.zeile.id }
  const kinder = [...new Set(fk.filter((x) => ['kunde', 'fahrzeug', 'auftrag'].includes(x.z)).map((x) => x.t))].filter((t) => !['fahrzeug', 'auftrag', 'kunde', 'rechnung'].includes(t) && !t.startsWith('werkstatt_intern'))
  const VOR = { nachricht: { kanal: 'kunde', von: 'kunde', text: 'x' }, kunde_nachricht: { typ: 'hu', kanal: 'email', bezug: 'x' }, einwilligung: { zweck: 'werbung_email', quelle: 'x' }, datenschutz_vorgang: { art: 'auskunft', betreff: 'x' }, widerruf: { name: 'x', vertrag: 'x', email: 'x@example.org' }, fahrzeugschein: { daten: '{"halter":"Q9001Z"}' }, termin_anfrage: { portal_kunde_id: id.kunde, start: '2026-12-01', dauer_min: 30, leistung: 'x', name: 'x' }, leihvertrag: { art: 'leihe', von: '2026-12-01', bis: '2026-12-02' }, reifeneinlagerung: { status: 'ausgelagert', saison: 'winter' }, rechnung_versand: { status: 'gesendet', art: 'angebot', empfaenger: 'x@example.org', betreff: 'x' }, unfall: { art: 'haftpflicht' }, ticket: { titel: 'xxx' }, fahrzeugcheck: { art: 'annahme', punkte: '{"a":{"notiz":"Q9002Z"}}', angebote: '[]' }, auftrag_foto: { art: 'schaden', bild: 'data:image/jpeg;base64,x' }, technikarchiv: { art: 'wissen', titel: 'x', inhalt: 'x', quelle: 'x' }, angebot: { nr: 1, positionen: '[{"pos":1,"bezeichnung":"Q9003Z"}]', netto: 1, brutto: 1.19, gueltig_bis: '2027-01-01' } }
  marken.Q9001Z = 'fahrzeugschein.daten'; marken.Q9002Z = 'fahrzeugcheck.punkte'; marken.Q9003Z = 'angebot.positionen'
  VOR.wartungsintervall = { arbeit: 'x', quelle: 'x', faellig_km: 5 }; VOR.fahrzeugtechnik = { merkmal: 'motor', wert: 'x', quelle: 'x' }; VOR.betriebsstoff = { art: 'Motoröl', bereich: 'x', freigabe: 'x', menge: 1, einheit: 'l', quelle: 'x' }
  VOR.bestellung = { lieferant_id: (await q(`insert into lieferant(name) values('L') returning id`))[0].id }
  const lw = (await q(`insert into leihwagen(kennzeichen,marke) values('RO-L 1','x') returning id`))[0]; VOR.leihvertrag.leihwagen_id = lw.id
  for (const t of kinder) { const r = await anlegen(t, VOR[t] || {}); if (r.fehler) probl.push(`${t}: ${r.fehler.slice(0, 140)}`) }
  await db.exec("set session_replication_role=replica; update leihvertrag set status='zurueck'; set session_replication_role=origin");
  assert.deepEqual(probl, ['portal_foto_freigabe: braucht foto_id'], 'Neue Tabelle? Oben in VOR gültige Werte ergänzen')
  assert.ok(Object.keys(marken).length > 120, `nur ${Object.keys(marken).length} Felder geprüft`)
  await q(`select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}',false)`); await db.exec('set role authenticated')
  const j = (await q('select kunde_auskunft($1) j', [id.kunde]))[0].j, a = JSON.stringify(j), pdf = JSON.stringify(auskunftAbschnitte(j))
  assert.deepEqual(Object.entries(marken).filter(([m, f]) => !a.includes(m) && !NICHT_IN_AUSKUNFT.test(f)).map((x) => x[1]), [], 'fehlt in der Auskunft')
  assert.deepEqual(Object.entries(marken).filter(([m, f]) => a.includes(m) && !pdf.includes(m) && !BILD.test(f)).map((x) => x[1]), [], 'fehlt im PDF')

  await q(`select kunde_anonymisieren($1,'Test')`, [id.kunde]); await db.exec('reset role')
  // Zwölf Jahre später
  await db.exec(`set session_replication_role = replica; update auftrag set status = 'storniert', annahme_am = now() - interval '12 years', fertig_am = null; update dokument set erstellt_am = now() - interval '12 years', unterschrieben_am = null;
    update rechnung_versand set gesendet_am = now() - interval '12 years'; update leihvertrag set status = 'zurueck', bis = now() - interval '12 years', von = now() - interval '13 years', verlaengert_bis = null, rueckgabe_am = null;
    update datenschutz_vorgang set status = 'erledigt', eingang_am = now() - interval '12 years', erledigt_am = now() - interval '12 years'; update widerruf set status = 'erledigt', erledigt_am = now() - interval '12 years'; set session_replication_role = origin; set role authenticated`)
  // Solange ein Unfall offen dokumentiert ist, bleiben die Beweise am Auftrag; deshalb „dokumente“ zuerst
  for (const { art } of await q(`select art from loeschfrist order by art <> 'dokumente'`)) { await q('select loeschfrist_ausfuehren($1)', [art]); assert.equal((await q('select loeschfrist_ausfuehren($1) n', [art]))[0].n, 0, `${art}: findet immer wieder dasselbe`) }
  await db.exec('reset role')
  const rest = new Set()
  for (const { t } of await q(`select quote_ident(schemaname)||'.'||quote_ident(tablename) t from pg_tables where schemaname in ('public','werkstatt_intern')`)) for (const { j } of await q(`select to_jsonb(zz)::text j from ${t} zz`)) for (const m of j.match(/Q\d{4}Z/g) || []) rest.add((t.includes('audit_log') ? 'Protokoll: ' : '') + marken[m])
  assert.deepEqual([...rest].filter((x) => !DARF_BLEIBEN.some((r) => r.test(x.replace('Protokoll: ', '')))).sort(), [])
  assert.equal((await q(`select count(*)::int n from pg_trigger where tgenabled = 'D'`))[0].n, 0, 'Schutz wieder an')
  await db.close()
})
