// Supabase Edge Function: holt die verbundenen Google Kalender (nur lesen) und legt die Termine für den Terminplan ab.
//
// Verbinden: in der App unter Terminplan → Einrichten → Google Kalender die „Privatadresse im iCal-Format“ einfügen.
// Hochladen: supabase functions deploy kalender-abrufen --no-verify-jwt   (die Funktion prüft selbst, wer aufruft)
// Automatisch alle 15 Minuten: siehe README. Benötigt Migration 115. Keine eigenen Secrets.

import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { nurAngemeldet } from '../_shared/zugriff-deno.ts'
import { abrufenAlle } from './abruf.js'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const verboten = await nurAngemeldet(req, { service: true })   // Grenze: kalender_faellig gibt jeden Kalender höchstens einmal je Minute heraus
  if (verboten) return verboten
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    return json(200, await abrufenAlle({ db, holen: fetch, jetzt: Date.now() }))
  } catch (e) {
    console.error(String((e as Error)?.message || e))
    return json(400, { error: 'Kalender konnten nicht abgerufen werden.' })
  }
})
