// Edge Function „datensicherung“: tägliche Sicherung in den privaten Storage-Bucket „sicherung“.
// Aufruf per pg_cron + pg_net (siehe README) oder manuell:
//   curl -X POST https://<projekt>.supabase.co/functions/v1/datensicherung -H "x-sicherung-key: <SICHERUNG_KEY>"
// Secrets: SICHERUNG_KEY (Pflicht), SICHERUNG_PASSWORT (optional, verschlüsselt die Datei),
//          SICHERUNG_TAGE (optional, wie lange Sicherungen im Bucket bleiben, Standard 90)
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import JSZip from 'npm:jszip@3.10.1'
import { ladenMitSupabase, sicherungErstellen } from './kern.js'
import { pruefeSchluessel } from '../_shared/zugriff.js'

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Nur POST', { status: 405 })
  const zugang = pruefeSchluessel(req.headers.get('x-sicherung-key'), Deno.env.get('SICHERUNG_KEY'))
  if (!zugang.ok) return new Response(zugang.grund, { status: zugang.status })

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  try {
    const { data: tabellen, error } = await sb.rpc('sicherung_tabellen')
    if (error) throw error
    const { data: firma } = await sb.from('firma').select('name').maybeSingle()
    const passwort = Deno.env.get('SICHERUNG_PASSWORT') || null
    const s = await sicherungErstellen({
      tabellen: (tabellen as any[]).map((t: any) => typeof t === 'string' ? t : Object.values(t)[0] as string),
      laden: ladenMitSupabase(sb), JSZip, passwort,
      info: { firma: firma?.name || null, art: 'automatisch' },
    })
    const tag = new Date().toISOString().slice(0, 10)
    const datei = `${tag.slice(0, 7)}/sicherung-${tag}${passwort ? '-verschluesselt' : ''}.zip`
    const up = await sb.storage.from('sicherung').upload(datei, new Blob([s.bytes]), { upsert: true, contentType: 'application/zip' })
    if (up.error) throw up.error
    await sb.from('datensicherung').insert({ art: 'automatisch', datei, bytes: s.bytes.length, tabellen: s.manifest.tabellen.length,
      datensaetze: s.manifest.datensaetze, sha256: s.sha256, verschluesselt: s.verschluesselt, erstellt_von: 'automatisch' })

    // Alte Sicherungen im Bucket aufräumen (die Protokollzeile bleibt)
    const tage = Number(Deno.env.get('SICHERUNG_TAGE') || 90)
    const grenze = new Date(Date.now() - tage * 86400000).toISOString().slice(0, 10)
    const { data: ordner } = await sb.storage.from('sicherung').list('', { limit: 1000 })
    for (const o of ordner || []) {
      const { data: dateien } = await sb.storage.from('sicherung').list(o.name, { limit: 1000 })
      const alt = (dateien || []).filter((d) => (d.name.match(/\d{4}-\d{2}-\d{2}/)?.[0] || '9999') < grenze).map((d) => `${o.name}/${d.name}`)
      if (alt.length) await sb.storage.from('sicherung').remove(alt)
    }
    return Response.json({ ok: true, datei, bytes: s.bytes.length, datensaetze: s.manifest.datensaetze })
  } catch (e) {
    await sb.from('meldung').insert({ art: 'sicherung', titel: 'Datensicherung fehlgeschlagen', text: String((e as Error).message || e), link: '#/einstellungen' })
    return Response.json({ ok: false, fehler: String((e as Error).message || e) }, { status: 500 })
  }
})
