import { rpc, supabase, q } from '../supabase'
import { gueltigeRechnung } from './ablauf'
import { istAngebot } from './vorgaenge'
import { pruefen } from './endkontrolle'

/** Bestellte Teile, deren Lieferung weder zugeordnet noch an der Bestellung vermerkt ist */
export async function nichtGeliefert(id, positionen) {
  const offen = positionen.filter((p) => p.bestellposition_id && !p.wareneingang_position_id)
  if (!offen.length) return []
  const best = await q(supabase.from('bestellung').select('status, bestellposition(id)').eq('auftrag_id', id).in('status', ['entwurf', 'bestellt']))
  const ids = new Set(best.flatMap((b) => b.bestellposition.map((p) => p.id)))
  return offen.filter((p) => ids.has(p.bestellposition_id))
}

/**
 * Der kurze Weg zur Rechnung, von überall gleich: Auftrag fertig melden, Uhr anhalten, Entwurf anlegen.
 * Festgeschrieben wird hier nie, das bleibt eine eigene Entscheidung auf der Rechnung.
 * → Nummer (id) der Rechnung oder false, wenn jemand abgebrochen hat
 */
export async function rechnungAusAuftrag(id, dialog, warnen = () => {}) {
  const [a, pos, rechnungen, fragen] = await Promise.all([
    q(supabase.from('auftrag').select('id, status, angebot, fertig_am, fahrzeug_id').eq('id', id).single()),
    q(supabase.from('auftragsposition').select('id, bezeichnung, bestellposition_id, wareneingang_position_id').eq('auftrag_id', id)),
    q(supabase.from('rechnung').select('id, typ, status, storno_von_id').eq('auftrag_id', id).order('erstellt_am')),
    q(supabase.from('freigabe').select('text').eq('auftrag_id', id).eq('status', 'offen').gte('gueltig_bis', new Date().toISOString())),
  ])
  const schon = gueltigeRechnung(rechnungen)
  if (schon) return schon.id   // es gibt sie schon, vielleicht von einem anderen Gerät
  if (a.status === 'storniert') throw new Error('Der Auftrag ist storniert.')
  if (!pos.length) throw new Error('Auftrag hat keine Positionen. Bitte zuerst Arbeit und Teile eintragen.')
  if (istAngebot(a) && !(await dialog.confirm('Der Kunde hat das Angebot noch nicht zugesagt. Trotzdem weitermachen?', { title: 'Angebot noch offen', ok: 'Trotzdem weiter' }))) return false
  // Nach dem Festschreiben kann der Kunde nicht mehr zusagen
  if (fragen.length && !(await dialog.confirm(`Der Kunde hat noch nicht geantwortet: ${fragen.map((f) => f.text).join(', ')}. Ist die Rechnung geschrieben, kann er nicht mehr zusagen. Trotzdem abrechnen?`, { title: 'Anfrage noch offen', ok: 'Trotzdem abrechnen' }))) return false
  const fehlt = await nichtGeliefert(id, pos)
  if (fehlt.length && !(await dialog.confirm(`Bestellt, aber noch nicht geliefert: ${fehlt.map((p) => p.bezeichnung).join(', ')}. Trotzdem abrechnen?`, { ok: 'Rechnung erstellen' }))) return false
  if (a.status !== 'fertig' && a.status !== 'abgerechnet') {
    const kontrolle = await pruefen(dialog, await q(supabase.from('firma').select('*').limit(1).maybeSingle()), a)
    if (kontrolle === null) return false
    await q(supabase.from('auftrag').update({ status: 'fertig', fertig_am: a.fertig_am || new Date().toISOString(), ...(kontrolle ? { endkontrolle: kontrolle } : {}) }).eq('id', id).eq('status', a.status))   // nur, wenn ihn niemand gerade storniert oder weitergeschaltet hat
    await rpc('zeit_stopp', { p_auftrag: id }).catch(() => warnen('Die Rechnung ist angelegt, aber die Arbeitszeit-Uhr läuft vielleicht noch. Bitte in der Stempeluhr nachsehen.'))
  }
  return rpc('rechnung_aus_auftrag', { p_auftrag: id })
}
