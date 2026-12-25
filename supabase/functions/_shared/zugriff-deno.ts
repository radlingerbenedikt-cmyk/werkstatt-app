// Deno-Anbindung der Zugriffsprüfung (siehe zugriff.js)
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { pruefeZugriff } from './zugriff.js'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/** Liefert null, wenn der Aufruf erlaubt ist, sonst eine Fehlerantwort. grenze: zählt den Aufruf je Konto (Migration 069) */
export async function nurAngemeldet(req: Request, { service = false, grenze = '' }: { service?: boolean; grenze?: '' | 'mail' | 'ki' | 'push' | 'postfach' } = {}): Promise<Response | null> {
  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY')!
  // Aufruf aus der eigenen Datenbank (Migration 102): eigener Schlüssel aus dem Vault statt des Hauptschlüssels
  const dienst = service ? req.headers.get('x-dienst-key') : null
  if (dienst) {
    const { data, error } = await createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } }).rpc('dienst_key_ok', { p_key: dienst })
    if (!error && data === true) return null
    return new Response(JSON.stringify({ error: 'Nicht erlaubt.' }), { status: 401, headers: { ...CORS, 'content-type': 'application/json' } })
  }
  const z = await pruefeZugriff(req.headers.get('authorization'), {
    service,
    serviceKeys: [Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), Deno.env.get('SUPABASE_SECRET_KEY')],
    nutzerAusToken: async (token: string) => {
      const { data, error } = await createClient(url, anon, { auth: { persistSession: false } }).auth.getUser(token)
      return error ? null : data.user
    },
    // Freischaltung (Migration 054) über die API mit dem Token des Benutzers prüfen
    freigeschaltet: async (token: string) => {
      const sb = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
      const { data, error } = await sb.rpc('zugang_ich')
      if (error) return error.code === 'PGRST202' ? null : false   // PGRST202: Funktion fehlt → 054 noch nicht eingespielt
      return data?.freigeschaltet === true
    },
    verbrauch: grenze ? async (token: string) => {
      const sb = createClient(url, anon, { auth: { persistSession: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
      const { data, error } = await sb.rpc('verbrauch_buchen', { p_art: grenze })
      if (error?.code === 'PGRST202') return null   // 069 noch nicht eingespielt
      if (/Unbekannte Art/.test(error?.message || '')) return null   // 070 noch nicht eingespielt
      if (error) throw new Error(error.message)
      return data === true
    } : undefined,
  })
  if (z.ok) return null
  return new Response(JSON.stringify({ error: z.grund }), { status: z.status, headers: { ...CORS, 'content-type': 'application/json' } })
}
