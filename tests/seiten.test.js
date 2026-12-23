import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { REIHENFOLGE, ZU_VIEL, mitSeiten } from '../src/lib/seiten.js'
import { frischeDatenbank } from '../scripts/pglite-db.mjs'

/** Server wie Supabase: höchstens `max` Zeilen, 414 bei langen Adressen */
function server(daten, max = 1000) {
  const anfragen = []
  const basis = async (ziel) => {
    const u = new URL(ziel); anfragen.push(u)
    if (u.href.length > 8000) return new Response('{}', { status: 414 })
    let z = [...daten]
    for (const [k, v] of u.searchParams) if (v.startsWith('in.(')) { const w = v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')); z = z.filter((d) => w.includes(String(d[k]))) }
    for (const o of (u.searchParams.get('order') || '').split(',').filter(Boolean).reverse()) { const [s, r] = o.split('.'); z.sort((a, b) => (a[s] < b[s] ? -1 : a[s] > b[s] ? 1 : 0) * (r === 'desc' ? -1 : 1)) }
    const ab = Number(u.searchParams.get('offset') || 0)
    z = z.slice(ab, ab + Math.min(max, Number(u.searchParams.get('limit') || Infinity)))
    return new Response(JSON.stringify(z), { headers: { 'content-range': z.length ? `${ab}-${ab + z.length - 1}/*` : '*/*' } })
  }
  return { anfragen, hole: async (abfrage, opt) => { const r = await mitSeiten(basis)(`https://x.supabase.co/rest/v1/${abfrage}`, opt); return r.ok ? r.json() : { status: r.status, ...(await r.json()) } } }
}
const reihe = (n) => Array.from({ length: n }, (_, i) => ({ id: `${i}`.padStart(6, '0'), gruppe: i % 3 }))

test('Abgeschnittene Antworten werden vollständig nachgelesen, kleine nicht doppelt angefragt', async () => {
  for (const n of [0, 1, 999, 1000, 1001, 2000, 2350]) assert.equal((await server(reihe(n)).hole('artikel?select=*')).length, n, `${n}`)
  const klein = server(reihe(999)); await klein.hole('artikel?select=*'); assert.equal(klein.anfragen.length, 1)
  assert.equal((await server(reihe(1234), 500).hole('artikel?select=*')).length, 1234)       // kleineres Max rows
})
test('Verlangtes Limit und Reihenfolge bleiben', async () => {
  assert.equal((await server(reihe(3000)).hole('artikel?select=*&limit=1000')).length, 1000)
  assert.equal((await server(reihe(3000)).hole('artikel?select=*&limit=1500')).length, 1500)
  const z = await server(reihe(2500)).hole('artikel?select=*&order=gruppe.desc')
  assert.equal(new Set(z.map((x) => x.id)).size, 2500)
  assert.ok(z.every((x, i) => !i || z[i - 1].gruppe >= x.gruppe))
})
test('Sehr lange Listen in .in() werden aufgeteilt und wieder sortiert', async () => {
  const alle = reihe(3000), s = server(alle), ids = alle.map((x) => x.id)
  const z = await s.hole(`artikel?select=*&id=in.(${ids.join(',')})&order=id.desc`)
  assert.equal(z.length, 3000); assert.equal(z[0].id, '002999'); assert.equal(z.at(-1).id, '000000')
  assert.ok(s.anfragen.every((u) => u.href.length <= 5000))
  assert.equal((await s.hole(`artikel?select=*&id=in.(${ids.join(',')})&order=id.asc&limit=10`)).length, 10)
})
test('Lieber eine klare Meldung als eine unvollständige Liste', async () => {
  const kaputt = async (ziel) => (new URL(ziel).searchParams.has('offset') ? new Response('{"message":"column does not exist"}', { status: 400 }) : new Response(JSON.stringify(reihe(1000)), { headers: { 'content-range': '0-999/*' } }))
  const r = await mitSeiten(kaputt)('https://x.supabase.co/rest/v1/artikel?select=*')
  assert.equal(r.status, 500); assert.equal((await r.json()).message, ZU_VIEL)
})
test('Schreiben, Einzelsätze, Funktionen und Anmeldung laufen unverändert durch', async () => {
  const gesehen = []
  const f = mitSeiten(async (z, o) => { gesehen.push([z, o]); return new Response('[]', { headers: { 'content-range': '0-999/*' } }) })
  for (const [z, o] of [['https://x/rest/v1/artikel?select=*', { method: 'PATCH' }], ['https://x/rest/v1/rpc/teile_offen', { method: 'POST' }], ['https://x/auth/v1/user', {}], ['https://x/rest/v1/artikel?id=eq.1', { headers: { Accept: 'application/vnd.pgrst.object+json' } }]]) await f(z, o)
  assert.equal(gesehen.length, 4)
})
test('Jede Tabelle und Sicht der App hat eine feste, vorhandene und eindeutige Reihenfolge', async () => {
  const dateien = fs.readdirSync(new URL('../src', import.meta.url), { recursive: true }).filter((f) => /\.jsx?$/.test(f) && !f.startsWith('demo'))
  const text = dateien.map((f) => fs.readFileSync(path.join(new URL('../src', import.meta.url).pathname, f), 'utf8')).join('\n')
  const namen = new Set([...text.matchAll(/(?<!storage\s*\.?)\.from\('([a-z_]+)'\)\s*\.select/g)].map((m) => m[1]))
  assert.ok(namen.size > 50)
  const db = await frischeDatenbank()
  try {
    const da = (await db.query("select table_name t, array_agg(column_name::text) s from information_schema.columns where table_schema = 'public' group by 1")).rows
    for (const n of namen) {
      const s = da.find((x) => x.t === n)?.s; assert.ok(s, `${n} gibt es nicht`)
      for (const k of REIHENFOLGE[n] || ['id']) assert.ok(s.includes(k), `${n}: Spalte ${k} fehlt, bitte in src/lib/seiten.js eintragen`)
    }
  } finally { await db.close() }
})
