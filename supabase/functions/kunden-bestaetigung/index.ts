// Supabase Edge Function: schickt Kunden sofort die Eingangsbestätigung eines Widerrufs bzw. die Auftragsbestätigung.
// Wird von den öffentlichen Seiten ohne Anmeldung aufgerufen. Schutz: Der Aufrufer nennt nur eine zufällige Kennung;
// Empfänger und Text kommen aus der Datenbank, und jede Bestätigung geht genau einmal raus (Migration 068).
//
// Bereitstellen (nutzt dieselben Mail-Secrets wie mail-senden):
//   supabase functions deploy kunden-bestaetigung --no-verify-jwt
import nodemailer from 'npm:nodemailer@10.6.0'
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { pruefe, sende } from '../mail-senden/versand.js'
import { bestaetigen } from '../_shared/recht.js'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json(405, { error: 'Nur POST' })
  try {
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY'))!, { auth: { persistSession: false } })
    const cfg = {
      resendKey: Deno.env.get('RESEND_API_KEY'), host: Deno.env.get('SMTP_HOST'), port: Number(Deno.env.get('SMTP_PORT') || 465),
      user: Deno.env.get('SMTP_USER'), pass: Deno.env.get('SMTP_PASS'), from: Deno.env.get('MAIL_FROM') || Deno.env.get('SMTP_USER'), fromName: Deno.env.get('MAIL_FROM_NAME'),
    }
    const aufruf = async (name: string, art: string, id: string) => {
      const { data, error } = await sb.rpc(name, { p_art: art, p_schluessel: id })
      if (error) throw new Error(error.message)
      return data
    }
    const r = await bestaetigen(await req.json().catch(() => null), {
      holen: (art: string, id: string) => aufruf('bestaetigung_holen', art, id),
      freigeben: (art: string, id: string) => aufruf('bestaetigung_freigeben', art, id),
      senden: (m: unknown) => sende(nodemailer, cfg, pruefe(m, cfg)),
    })
    return json(r.status, r.body)
  } catch (e) {
    console.error(e)
    return json(500, { error: 'Die Bestätigung konnte nicht gesendet werden.' })
  }
})
