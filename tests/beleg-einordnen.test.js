import test from 'node:test'
import assert from 'node:assert/strict'
import { einordnen, ist_pdf } from '../supabase/functions/postfach-abrufen/einordnen.js'
import { pruefeEingabe } from '../supabase/functions/lieferschein-lesen/eingabe.js'

// Kleiner Ersatz für den Supabase-Client: merkt sich Filter, RPCs und Updates
function fakeDb(belege, rpcAntwort = () => ({ data: { zugeordnet: 1 } })) {
  const log = { filter: [], rpc: [], updates: [], listen: [] }
  const kette = (tabelle) => {
    const k = {
      f: [], spalten: '',
      treffer: () => belege.filter((b) => k.f.every(([f, w]) => (w === null ? b[f] == null : b[f] === w)) && (!k.pdf || ist_pdf(b)))
        .map((b) => Object.fromEntries(k.spalten.split(', ').map((s) => [s, b[s]]))),
      select: (s) => { k.spalten = s; return k }, order: () => k,
      limit: async (n) => { log.listen.push(k.spalten); return { data: k.treffer().slice(0, n) } },
      maybeSingle: async () => ({ data: k.treffer()[0] ?? null }),
      or: (o) => { assert.equal(o, 'mime_typ.ilike.*pdf*,dateiname.ilike.*.pdf'); k.pdf = true; return k },
      eq: (f, w) => { k.f.push([f, w]); log.filter.push([f, w]); return k },
      is: (f, w) => { k.f.push([f, w]); log.filter.push([f, w]); return k },
      update: (u) => { k.upd = u; return k },
      then: (ok) => { if (k.upd) for (const b of belege.filter((x) => k.f.every(([f, w]) => x[f] === w))) log.updates.push({ tabelle, id: b.id, ...k.upd }); ok({}) },
    }
    return k
  }
  return { log, from: kette, rpc: async (name, args) => { log.rpc.push({ name, args }); return rpcAntwort(args) } }
}

test('Einordnen: nur neue PDFs, ausgelesene Daten gehen an beleg_einlesen', async () => {
  const db = fakeDb([
    { id: 'a', status: 'neu', notiz: null, dateiname: 'LS.pdf', mime_typ: 'application/pdf', inhalt_base64: 'eA==' },
    { id: 'b', status: 'neu', notiz: null, dateiname: 'rechnung.xml', mime_typ: 'application/xml', inhalt_base64: 'eA==' },
  ])
  const gelesen = []
  const r = await einordnen({ db, lesen: async (b) => { gelesen.push(b.id); return { art: 'lieferschein', positionen: [] } } })
  assert.deepEqual(gelesen, ['a'], 'E-Rechnungen (XML) liest die App selbst ein')
  assert.deepEqual(db.log.rpc, [{ name: 'beleg_einlesen', args: { p_posteingang: 'a', p_daten: { art: 'lieferschein', positionen: [] } } }])
  assert.deepEqual(r, { eingeordnet: 1, zugeordnet: 1, fehlgeschlagen: 0 })
  assert.ok(db.log.filter.some(([f, w]) => f === 'notiz' && w === null), 'fehlgeschlagene werden nicht endlos wiederholt')
})

test('Einordnen: Fehler landet als Notiz, Rest läuft weiter', async () => {
  const db = fakeDb([
    { id: 'x', status: 'neu', notiz: null, dateiname: 'kaputt.pdf', inhalt_base64: 'eA==' },
    { id: 'y', status: 'neu', notiz: null, dateiname: 'gut.PDF', inhalt_base64: 'eA==' },
  ])
  const r = await einordnen({ db, lesen: async (b) => (b.id === 'x' ? { error: 'Claude-API 529' } : { positionen: [] }) })
  assert.equal(r.fehlgeschlagen, 1)
  assert.equal(r.eingeordnet, 1)
  assert.match(db.log.updates[0].notiz, /fehlgeschlagen: Claude-API 529/)
  assert.equal(db.log.updates[0].id, 'x')
})

test('Einordnen: höchstens max Belege pro Lauf; „nochmal“ nimmt auch fehlgeschlagene', async () => {
  const viele = Array.from({ length: 9 }, (_, i) => ({ id: String(i), status: 'neu', notiz: i === 0 ? 'Automatisch einordnen fehlgeschlagen: x' : null, dateiname: `${i}.pdf`, inhalt_base64: 'eA==' }))
  const r = await einordnen({ db: fakeDb(viele), lesen: async () => ({}), max: 3 })
  assert.equal(r.eingeordnet, 3)
  const db2 = fakeDb(viele)
  await einordnen({ db: db2, lesen: async () => ({}), max: 20, nochmal: true })
  assert.equal(db2.log.rpc.length, 9)
})

test('Einordnen: viele liegengebliebene XML-Dateien halten neue PDFs nicht auf, Inhalte kommen einzeln', async () => {
  const belege = [...Array.from({ length: 40 }, (_, i) => ({ id: `x${i}`, status: 'neu', notiz: null, dateiname: `${i}.xml`, mime_typ: 'application/xml', inhalt_base64: 'eA==' })),
    { id: 'pdf', status: 'neu', notiz: null, dateiname: 'neu.pdf', inhalt_base64: 'eA==' }]
  const db = fakeDb(belege)
  const gelesen = []
  await einordnen({ db, lesen: async (b) => { gelesen.push([b.id, b.inhalt_base64]); return {} } })
  assert.deepEqual(gelesen, [['pdf', 'eA==']])
  assert.ok(!db.log.listen[0].includes('inhalt_base64'), 'die Liste lädt keine Dateiinhalte')
})

test('Einordnen: inzwischen eingeordnete Belege überspringen, nach der Zeitgrenze aufhören', async () => {
  const neu = () => ['a', 'b', 'c'].map((id) => ({ id, status: 'neu', notiz: null, dateiname: `${id}.pdf`, inhalt_base64: 'eA==' }))
  const belege = neu()
  const gelesen = []
  const r = await einordnen({ db: fakeDb(belege), lesen: async (b) => { gelesen.push(b.id); belege[1].status = 'uebernommen'; return {} } })
  assert.deepEqual(gelesen, ['a', 'c'])
  assert.equal(r.fehlgeschlagen, 0)
  // Ein zweiter Lauf war schneller: keine Fehlernotiz am fertigen Beleg
  const b2 = neu(); const db2 = fakeDb(b2, () => { b2[0].status = 'uebernommen'; return { error: { message: 'schon da' } } })
  await einordnen({ db: db2, lesen: async () => ({}), max: 1 })
  assert.deepEqual(db2.log.updates, [])
  let zeit = 0
  const spaet = await einordnen({ db: fakeDb(neu()), lesen: async () => { zeit += 50000; return {} }, jetzt: () => zeit })
  assert.equal(spaet.eingeordnet, 2)
})

test('PDF-Erkennung und Leseart „beleg“', () => {
  assert.equal(ist_pdf({ dateiname: 'a.pdf' }), true)
  assert.equal(ist_pdf({ dateiname: 'scan', mime_typ: 'application/pdf' }), true)
  assert.equal(ist_pdf({ dateiname: 'a.xml', mime_typ: 'application/xml' }), false)
  assert.equal(pruefeEingabe({ modus: 'beleg', datei_base64: 'eA==', media_type: 'application/pdf' }).modus, 'beleg')
})
