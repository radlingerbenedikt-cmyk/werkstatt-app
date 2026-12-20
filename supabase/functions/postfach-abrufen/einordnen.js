// Ordnet neue PDF-Belege aus dem Posteingang automatisch ein – reine Logik, lokal testbar.
// lesen(beleg) liefert die ausgelesenen Daten (Edge Function lieferschein-lesen, modus "beleg"),
// beleg_einlesen (Migration 058) legt daraus den Wareneingang an und ordnet per FIN zu.
// Pro Lauf nur wenige Belege (Laufzeit der Function); der Rest kommt beim nächsten Lauf dran.
// Fehlgeschlagene Belege bekommen eine Notiz und bleiben „neu“ – sie werden nicht endlos wiederholt
// und lassen sich in der App von Hand einordnen.

export const PRO_LAUF = 5
export const ist_pdf = (b) => /pdf/i.test(b.mime_typ || '') || /\.pdf$/i.test(b.dateiname || '')

export async function einordnen({ db, lesen, max = PRO_LAUF, nochmal = false }) {
  const ergebnis = { eingeordnet: 0, zugeordnet: 0, fehlgeschlagen: 0 }
  let abfrage = db.from('posteingang').select('id, dateiname, mime_typ, inhalt_base64').eq('status', 'neu')
  if (!nochmal) abfrage = abfrage.is('notiz', null)   // fehlgeschlagene nur auf ausdrücklichen Wunsch erneut
  const { data, error } = await abfrage.order('empfangen_am').limit(max * 3)
  if (error) throw new Error(error.message)
  for (const b of (data || []).filter(ist_pdf).slice(0, max)) {
    try {
      const daten = await lesen(b)
      if (!daten || typeof daten !== 'object' || daten.error) throw new Error(daten?.error || 'nichts erkannt')
      const r = await db.rpc('beleg_einlesen', { p_posteingang: b.id, p_daten: daten })
      if (r.error) throw new Error(r.error.message)
      ergebnis.eingeordnet++
      ergebnis.zugeordnet += Number(r.data?.zugeordnet || 0)
    } catch (e) {
      ergebnis.fehlgeschlagen++
      const grund = String(e?.message || e).slice(0, 300)
      await db.from('posteingang').update({ notiz: `Automatisch einordnen fehlgeschlagen: ${grund}` }).eq('id', b.id)
    }
  }
  return ergebnis
}
