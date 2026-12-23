// Ordnet neue PDF-Belege aus dem Posteingang automatisch ein – reine Logik, lokal testbar.
// lesen(beleg) liefert die ausgelesenen Daten (Edge Function lieferschein-lesen, modus "beleg"),
// beleg_einlesen (Migration 058) legt daraus den Wareneingang an und ordnet per FIN zu.
// Pro Lauf nur wenige Belege (Laufzeit der Function); der Rest kommt beim nächsten Lauf dran.
// Fehlgeschlagene Belege bekommen eine Notiz und bleiben „neu“ – sie werden nicht endlos wiederholt
// und lassen sich in der App von Hand einordnen.

export const PRO_LAUF = 5
export const ist_pdf = (b) => /pdf/i.test(b.mime_typ || '') || /\.pdf$/i.test(b.dateiname || '')

/** Danach wird kein weiterer Beleg angefangen: Supabase bricht die Function nach 150 Sekunden ab */
const ZEIT_MS = 75000

export async function einordnen({ db, lesen, max = PRO_LAUF, nochmal = false, zeitMs = ZEIT_MS, jetzt = Date.now }) {
  const ergebnis = { eingeordnet: 0, zugeordnet: 0, fehlgeschlagen: 0 }
  const start = jetzt()
  // Nur PDFs abfragen: sonst verstopfen liegengebliebene XML-Dateien die Liste. Inhalte einzeln laden (je bis 15 MB).
  let abfrage = db.from('posteingang').select('id, dateiname, mime_typ').eq('status', 'neu').or('mime_typ.ilike.*pdf*,dateiname.ilike.*.pdf')
  if (!nochmal) abfrage = abfrage.is('notiz', null)   // fehlgeschlagene nur auf ausdrücklichen Wunsch erneut
  const { data, error } = await abfrage.order('empfangen_am').limit(max)
  if (error) throw new Error(error.message)
  for (const b of (data || []).filter(ist_pdf).slice(0, max)) {
    if (jetzt() - start > zeitMs) break
    try {
      const inhalt = await db.from('posteingang').select('inhalt_base64').eq('id', b.id).eq('status', 'neu').maybeSingle()
      if (inhalt.error) throw new Error(inhalt.error.message)
      if (!inhalt.data) continue   // inzwischen von Hand oder von einem zweiten Lauf eingeordnet
      const daten = await lesen({ ...b, ...inhalt.data })
      if (!daten || typeof daten !== 'object' || daten.error) throw new Error(daten?.error || 'nichts erkannt')
      const r = await db.rpc('beleg_einlesen', { p_posteingang: b.id, p_daten: daten })
      if (r.error) throw new Error(r.error.message)
      ergebnis.eingeordnet++
      ergebnis.zugeordnet += Number(r.data?.zugeordnet || 0)
    } catch (e) {
      ergebnis.fehlgeschlagen++
      const grund = String(e?.message || e).slice(0, 300)
      await db.from('posteingang').update({ notiz: `Automatisch einordnen fehlgeschlagen: ${grund}` }).eq('id', b.id).eq('status', 'neu')
    }
  }
  return ergebnis
}
