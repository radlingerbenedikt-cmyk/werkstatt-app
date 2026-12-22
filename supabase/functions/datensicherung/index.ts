// Edge Function „datensicherung“: nächtliche Sicherung in den privaten Speicherbereich „sicherung“ und, wenn eingerichtet, außer Haus.
// Jeder Aufruf macht nur ein Stück (siehe nacht.js). Zeitplan und Einrichtung: README, Abschnitt 9. Von Hand:
//   curl -X POST https://<projekt>.supabase.co/functions/v1/datensicherung -H "x-sicherung-key: <SICHERUNG_KEY>"
//   Antwort mit "fertig": false → noch einmal aufrufen. Mit ?neu=1 beginnt ein neuer Satz, auch wenn es heute schon einen gibt.
// Secrets: SICHERUNG_KEY (Pflicht), SICHERUNG_PASSWORT (verschlüsselt, Pflicht für die Kopie außer Haus), SICHERUNG_TAGE (Standard 90),
//          SICHERUNG_S3_ADRESSE, SICHERUNG_S3_BUCKET, SICHERUNG_S3_ID, SICHERUNG_S3_SCHLUESSEL, SICHERUNG_S3_REGION (meist unnötig)
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'
import { ausserHaus, nachtlauf } from './nacht.js'
import { pruefeSchluessel } from '../_shared/zugriff.js'

const env = (name: string) => Deno.env.get(name)?.trim() || null

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Nur POST', { status: 405 })
  const zugang = pruefeSchluessel(req.headers.get('x-sicherung-key'), Deno.env.get('SICHERUNG_KEY'))
  if (!zugang.ok) return new Response(zugang.grund, { status: zugang.status })

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const eimer = sb.storage.from('sicherung')
  const passwort = env('SICHERUNG_PASSWORT')
  try {
    const r = await nachtlauf({
      schritt: async (name, p = {}) => {
        const { data, error } = await sb.rpc('sicherung_nacht', { p_schritt: name, p })
        if (error) throw new Error(error.code === 'PGRST202' ? 'Bitte zuerst Migration 076 einspielen.' : error.message)
        return data
      },
      intern: {
        schreiben: async (name: string, bytes: Uint8Array<ArrayBuffer>) => {
          const { error } = await eimer.upload(name, new Blob([bytes]), { upsert: true, contentType: 'application/octet-stream' })
          if (error) throw new Error(`Speicherbereich „sicherung“: ${error.message}`)
        },
        loeschen: async (namen: string[]) => {
          const { error } = await eimer.remove(namen)
          if (error) throw new Error(`Speicherbereich „sicherung“: ${error.message}`)
        },
      },
      ...ausserHaus(env, passwort),
      belegLaden: async (name) => {
        const { data, error } = await sb.storage.from('belege').download(name)
        if (error || !data) throw new Error(`Beleg ${name} nicht lesbar`)
        return new Uint8Array(await data.arrayBuffer())
      },
      passwort, tage: Number(env('SICHERUNG_TAGE')) || 90, neu: new URL(req.url).searchParams.has('neu'),
    })
    return Response.json(r)
  } catch (e) {
    return Response.json({ ok: false, fertig: false, fehler: String((e as Error).message || e) }, { status: 500 })
  }
})
