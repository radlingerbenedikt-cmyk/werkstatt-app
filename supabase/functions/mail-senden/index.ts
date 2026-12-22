// Supabase Edge Function: verschickt Rechnungen per E-Mail (PDF + E-Rechnung als Anhang).
// Nur angemeldete Benutzer der App dürfen sie aufrufen (eigene Prüfung, siehe _shared/zugriff.js –
// der öffentliche anon-Schlüssel allein reicht NICHT).
//
// Einrichten – Variante A: Gmail (oder anderes Postfach) über Port 465
//   supabase secrets set SMTP_HOST=smtp.gmail.com SMTP_PORT=465 \
//     SMTP_USER=deine@gmail.com SMTP_PASS=dein-16-stelliges-app-passwort \
//     MAIL_FROM_NAME="Kfz-Service Muster GmbH"
//
// Variante B: Resend (eigene Absender-Domain, sehr zuverlässig)
//   supabase secrets set RESEND_API_KEY=re_... MAIL_FROM=rechnung@deine-domain.de MAIL_FROM_NAME="Kfz-Service Muster GmbH"
//
// Bereitstellen:
//   supabase functions deploy mail-senden

import nodemailer from 'npm:nodemailer@10.6.0'
import { pruefe, sende } from './versand.js'
import { nurAngemeldet } from '../_shared/zugriff-deno.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const verboten = await nurAngemeldet(req, { grenze: 'mail' })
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
    const msg = pruefe(await req.json(), cfg)
    const r = await sende(nodemailer, cfg, msg)
    return json(200, { ok: true, id: r.id, weg: r.weg, von: msg.von })
  } catch (e) {
    return json(400, { error: String((e as Error)?.message || e) })
  }
})
