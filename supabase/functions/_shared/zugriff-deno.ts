// Deno-Anbindung der Zugriffsprüfung (siehe zugriff.js)
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { pruefeZugriff } from './zugriff.js'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/** Liefert null, wenn der Aufruf erlaubt ist, sonst eine 401-Antwort */
export async function nurAngemeldet(req: Request, { service = false } = {}): Promise<Response | null> {
  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  const z = await pruefeZugriff(req.headers.get('authorization'), {
    service,
    serviceKeys: [Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), Deno.env.get('SUPABASE_SECRET_KEY')],
    nutzerAusToken: async (token: string) => {
      const { data, error } = await createClient(url, anon, { auth: { persistSession: false } }).auth.getUser(token)
      return error ? null : data.user
    },
  })
  if (z.ok) return null
  return new Response(JSON.stringify({ error: z.grund }), { status: 401, headers: { ...CORS, 'content-type': 'application/json' } })
}
