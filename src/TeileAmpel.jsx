import { supabase, q } from './supabase'
import { teilebedarf } from './lib/teilebedarf'

/** Teile aller offenen Aufträge samt Stand. Immer alle, denn Lagerteile werden der Reihe nach verteilt */
export async function bedarfLaden() {
  const auftraege = await q(supabase.from('auftrag').select('id, auftragsnr, annahme_am, termin, status, kunde(anzeigename), fahrzeug(kennzeichen, marke, modell)').in('status', ['angenommen', 'in_arbeit']))
  const positionen = auftraege.length ? await q(supabase.from('auftragsposition').select('id, auftrag_id, pos, artikel_id, bezeichnung, menge, einheit, bestellposition_id, wareneingang_position_id, artikel(artikelnr, kategorie, bestandsgefuehrt, lieferant_id)').in('auftrag_id', auftraege.map((a) => a.id))) : []
  const posten = [...new Set(positionen.map((p) => p.bestellposition_id).filter(Boolean))]
  const lager = [...new Set(positionen.filter((p) => p.artikel?.bestandsgefuehrt).map((p) => p.artikel_id))]
  const [bestellt, bestand] = await Promise.all([
    posten.length ? q(supabase.from('bestellposition').select('id, bestellung(id, nr, status, bestellt_am, lieferant(name))').in('id', posten)) : [],
    lager.length ? q(supabase.from('v_lagerbestand').select('id, bestand').in('id', lager)) : [],
  ])
  return { auftraege, zeilen: teilebedarf(auftraege, positionen, new Map(bestellt.map((b) => [b.id, b.bestellung])), new Map(bestand.map((b) => [b.id, Number(b.bestand)]))) }
}

/** Punkt mit Text für den Terminplan. Ohne Teile im Auftrag: nichts */
export const TeilePunkt = ({ t, kurz }) => t ? <span className={`teile-punkt ${t.farbe}`} title={t.genau}>{kurz ? t.kurz : t.text}</span> : null
