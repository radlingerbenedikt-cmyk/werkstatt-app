// Supabase Edge Function: Push-Nachricht an alle angemeldeten Handys der Werkstatt.
// Wird über einen Database Webhook auf der Tabelle „meldung“ (INSERT) ausgelöst.
//
// Einrichten:
//   1. Schlüssel erzeugen:   npx web-push generate-vapid-keys
//   2. supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:info@deine-firma.de
//   3. Den öffentlichen Schlüssel auch in .env.local eintragen:  VITE_VAPID_PUBLIC_KEY=...
//   4. supabase functions deploy push-senden
//   5. Supabase → Database → Webhooks → „meldung“, Event INSERT → Supabase Edge Function „push-senden“

import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { anAlle, nachrichtAus } from './senden.js'
import { nurAngemeldet } from '../_shared/zugriff-deno.ts'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type' }
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const verboten = await nurAngemeldet(req, { service: true, grenze: 'push' })
  if (verboten) return verboten
  try {
    const vapid = { publicKey: Deno.env.get('VAPID_PUBLIC_KEY'), privateKey: Deno.env.get('VAPID_PRIVATE_KEY'), subject: Deno.env.get('VAPID_SUBJECT') || 'mailto:info@example.com' }
    if (!vapid.publicKey || !vapid.privateKey) return json(400, { error: 'VAPID-Schlüssel fehlen (siehe Anleitung „Push-Nachrichten“).' })
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: abos, error } = await db.rpc('push_empfaenger')   // nur freigeschaltete Konten, nicht während der Notsperre
    if (error) throw new Error(error.code === 'PGRST202' ? 'Bitte zuerst Migration 093 einspielen.' : error.message)
    const r = await anAlle({
      webpush, abos: abos || [], nachricht: nachrichtAus(await req.json().catch(() => ({}))), vapid,
      deaktivieren: async (id: string) => { await db.from('push_abo').update({ aktiv: false }).eq('id', id) },
    })
    return json(200, r)
  } catch (e) {
    return json(400, { error: String((e as Error)?.message || e) })
  }
})
