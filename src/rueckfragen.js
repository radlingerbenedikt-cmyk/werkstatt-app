import { supabase, q } from './supabase'
import { datum, isoDatum, num, uhr } from './lib/format'

/** Termin prüfen, bevor er gespeichert wird: liegt er in der Vergangenheit, ist der Platz dann schon belegt? false = lieber ändern. */
export async function terminFragen(dialog, { termin, dauer = 60, platz, ohne }) {
  if (!termin) return true
  const von = new Date(termin), bis = new Date(von.getTime() + dauer * 60000)
  if (isoDatum(von) < isoDatum() && !(await dialog.confirm(`Der Termin am ${datum(von)} ist schon vorbei. Stimmt das Datum?`, { title: 'Termin in der Vergangenheit', ok: 'Ja, stimmt', abbruch: 'Ändern' }))) return false
  if (!platz) return true
  // Nur ein Hinweis: Lässt er sich nicht laden, hält er das Speichern nicht auf
  const l = await q(supabase.from('auftrag').select('id, auftragsnr, termin, dauer_min, fahrzeug(kennzeichen)').eq('buehne_id', platz).in('status', ['angenommen', 'in_arbeit'])
    .gte('termin', new Date(von.getTime() - 24 * 3600000).toISOString()).lt('termin', bis.toISOString()).order('termin')).catch(() => [])
  const da = l.filter((a) => a.id !== ohne && new Date(a.termin).getTime() + (a.dauer_min || 60) * 60000 > von.getTime())
  if (!da.length) return true
  const text = da.map((a) => `${a.fahrzeug?.kennzeichen || a.auftragsnr}, ${uhr(a.termin)}–${uhr(new Date(new Date(a.termin).getTime() + (a.dauer_min || 60) * 60000))} Uhr`).join('\n')
  return dialog.confirm(`Auf diesem Platz steht dann schon:\n${text}\n\nTrotzdem einplanen?`, { title: 'Platz ist belegt', ok: 'Trotzdem einplanen', abbruch: 'Ändern' })
}

/** Weniger Kilometer, als am Fahrzeug stehen? Einmal nachfragen */
export const kmFragen = async (dialog, amFahrzeug, km) => !km || !amFahrzeug || Number(km) >= Number(amFahrzeug)
  || dialog.confirm(`Beim Fahrzeug stehen schon ${num(amFahrzeug)} km, eingetragen sind ${num(km)} km. Stimmt das?`, { title: 'Weniger Kilometer', ok: 'Ja, stimmt', abbruch: 'Ändern' })
