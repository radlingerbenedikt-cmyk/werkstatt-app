import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { mitTreffer, NICHT_GEAENDERT, NICHT_GELOESCHT } from '../src/lib/treffer.js'

const mit = (bereich, status = 204) => {
  const anfragen = []
  const sb = createClient('https://x.supabase.co', 'k', { auth: { persistSession: false }, global: { fetch: mitTreffer(async (u, o) => {
    anfragen.push({ url: String(u), prefer: new Headers(o.headers).get('prefer') || '' })
    return new Response(status === 204 ? null : '[]', { status, headers: bereich ? { 'content-range': bereich } : {} })
  }) } })
  return { sb, anfragen }
}

test('Kein Treffer beim Ändern oder Löschen eines Eintrags wird zur Meldung', async () => {
  const { sb, anfragen } = mit('*/0')
  assert.equal((await sb.from('kunde').update({ ort: 'x' }).eq('id', '1')).error.message, NICHT_GEAENDERT)
  assert.equal((await sb.from('kunde').delete().eq('id', '1')).error.message, NICHT_GELOESCHT)
  assert.equal((await sb.from('auftrag').update({ status: 'fertig' }).eq('id', '1').eq('status', 'in_arbeit')).error.message, NICHT_GEAENDERT)
  assert.ok(anfragen.every((a) => a.prefer.includes('count=exact')))
})

test('Treffer, fehlende Zählung, Sammeländerungen und Rückgabe der Zeilen bleiben unberührt', async () => {
  for (const b of ['*/1', '0-0/1', '*/10', null]) assert.equal((await mit(b).sb.from('kunde').update({ ort: 'x' }).eq('id', '1')).error, null)
  const { sb, anfragen } = mit('*/0')
  assert.equal((await sb.from('nachricht').update({ gelesen_am: 'x' }).eq('kunde_id', '1')).error, null)
  assert.equal(anfragen[0].prefer.includes('count='), false)
  const zurueck = await mit('*/0', 200).sb.from('bestellung').update({ status: 'bestellt' }).eq('id', '1').select('id')
  assert.deepEqual([zurueck.error, zurueck.data], [null, []])
})
