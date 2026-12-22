// Supabase Edge Function: holt Rechnungen (PDF/XML-Anhänge) aus einem eigenen Postfach
// – z. B. rechnung@deine-firma.de – und legt sie im Posteingang der App ab.
//
// Einrichten (Beispiel Gmail mit App-Passwort; IONOS: imap.ionos.de, Strato: imap.strato.de):
//   supabase secrets set IMAP_HOST=imap.gmail.com IMAP_PORT=993 \
//     IMAP_USER=rechnung@deine-firma.de IMAP_PASS=app-passwort [IMAP_ORDNER=INBOX] [IMAP_ZIELORDNER=Importiert]
//   supabase functions deploy postfach-abrufen
//
// Automatisch alle 30 Minuten: siehe README (Supabase → Integrations → Cron).
//
// Danach werden neue PDF-Belege automatisch ausgelesen (Rechnung/Lieferschein, Fahrgestellnummern)
// und eingeordnet – über die Function lieferschein-lesen (braucht ANTHROPIC_API_KEY).
// Abschalten: supabase secrets set AUTO_EINORDNEN=0

import { ImapFlow } from 'npm:imapflow@2.12.2'
import { simpleParser } from 'npm:mailparser@3.15.2'
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { abrufen, base64, sha256Hex } from './abruf.js'
import { einordnen } from './einordnen.js'
import { nurAngemeldet } from '../_shared/zugriff-deno.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const verboten = await nurAngemeldet(req, { service: true, grenze: 'postfach' })
  if (verboten) return verboten
  try {
    const cfg = {
      host: Deno.env.get('IMAP_HOST'), port: Deno.env.get('IMAP_PORT') || '993',
      user: Deno.env.get('IMAP_USER'), pass: Deno.env.get('IMAP_PASS'),
      ordner: Deno.env.get('IMAP_ORDNER') || 'INBOX', zielordner: Deno.env.get('IMAP_ZIELORDNER') || null,
    }
    if (!cfg.host || !cfg.user || !cfg.pass) return json(400, { error: 'Postfach nicht eingerichtet: IMAP_HOST, IMAP_USER und IMAP_PASS als Supabase-Secrets setzen (siehe Anleitung).' })
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const speichern = async (a: { inhalt: Uint8Array } & Record<string, unknown>) => {
      const bytes = new Uint8Array(a.inhalt)
      const { inhalt: _x, ...rest } = a
      const { error } = await db.from('posteingang').insert({ ...rest, inhalt_base64: base64(bytes), sha256: await sha256Hex(bytes), groesse: bytes.length })
      if (error && error.code === '23505') return false   // schon da
      if (error) throw Object.assign(new Error(error.message), { dauerhaft: /^2[23]/.test(error.code || '') })   // 22/23: Inhalt unzulässig
      return true
    }
    const r: Record<string, unknown> = await abrufen({ ImapFlow, simpleParser, cfg, speichern })
    if (Deno.env.get('AUTO_EINORDNEN') !== '0') {
      const dienst = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
      const lesen = async (b: { inhalt_base64: string }) => {
        const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/lieferschein-lesen`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${dienst}`, apikey: dienst, 'content-type': 'application/json' },
          body: JSON.stringify({ modus: 'beleg', datei_base64: b.inhalt_base64, media_type: 'application/pdf' }),
        })
        return await res.json().catch(() => ({ error: `lieferschein-lesen antwortet nicht (${res.status})` }))
      }
      r.einordnen = await einordnen({ db, lesen }).catch((e) => ({ fehler: String((e as Error)?.message || e) }))
    }
    return json(200, r)
  } catch (e) {
    const m = String((e as Error)?.message || e)
    return json(400, { error: (e as { authenticationFailed?: boolean })?.authenticationFailed || /auth|login|credentials/i.test(m) ? 'Anmeldung am Postfach fehlgeschlagen – Benutzer/App-Passwort prüfen.' : `Postfach-Abruf fehlgeschlagen: ${m}` })
  }
})
