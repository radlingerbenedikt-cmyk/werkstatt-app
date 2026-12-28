// Supabase Edge Function: erinnert Kunden am Vortag per E-Mail an ihren Termin.
//
// Einschalten: in der App unter Einstellungen → Kunden und E-Mail. Benötigt Migration 116 und dieselben Secrets wie mail-senden.
// Hochladen: supabase functions deploy termin-erinnern --no-verify-jwt   (die Funktion prüft selbst, wer aufruft)
// Zeitplan: siehe README. Nur die eigene Datenbank ruft sie auf, nie ein Benutzer.

import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import nodemailer from 'npm:nodemailer@10.6.0'
import { nurAngemeldet } from '../_shared/zugriff-deno.ts'
import { sende } from '../mail-senden/versand.js'
import { erinnernAlle } from './erinnern.js'

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (!req.headers.get('x-dienst-key')) return json(401, { error: 'Nicht erlaubt.' })
  const verboten = await nurAngemeldet(req, { service: true })
  if (verboten) return verboten
  try {
    const cfg = {
      resendKey: Deno.env.get('RESEND_API_KEY'),
      host: Deno.env.get('SMTP_HOST'),
      port: Number(Deno.env.get('SMTP_PORT') || 465),
      user: Deno.env.get('SMTP_USER'),
      pass: Deno.env.get('SMTP_PASS'),
      from: Deno.env.get('MAIL_FROM') || Deno.env.get('SMTP_USER'),
      fromName: Deno.env.get('MAIL_FROM_NAME'),
    }
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    return json(200, await erinnernAlle({ db, cfg, senden: (msg: unknown) => sende(nodemailer, cfg, msg) }))
  } catch (e) {
    console.error(String((e as Error)?.message || e))
    return json(400, { error: 'Erinnerungen konnten nicht verschickt werden.' })
  }
})
