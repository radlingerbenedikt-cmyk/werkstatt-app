import { kmAnsFahrzeug } from '../kmStand'
import { supabase, q, rpc } from '../supabase'
import { finKern } from './eingabe'
import { scheinDaten } from './scheinfelder'
import { scheinSichern } from './scheinspeicher'

const gibt = async (tabelle, id) => (await q(supabase.from(tabelle).select('*').eq('id', id).limit(1)))[0] || null

/**
 * Check-in speichern. Läuft auch später aus der Offline-Warteschlange –
 * deshalb mit festen IDs und wiederholbar (bereits Gespeichertes wird übersprungen).
 */
export async function speichereCheckin(p) {
  let K = p.kunde
  let FZ = p.fahrzeug
  const auftragId = p.terminId || p.ids.auftrag
  let a = await gibt('auftrag', auftragId)
  if (p.neu) {
    // Zweiter Anlauf nach einem Fehler: inzwischen berichtigte Angaben übernehmen
    const anlegen = async (tabelle, id, werte) => {
      const da = await gibt(tabelle, id)
      if (da && a?.unterschrieben_am) return da
      return q(da ? supabase.from(tabelle).update(werte).eq('id', id).select().single() : supabase.from(tabelle).insert({ id, ...werte }).select().single())
    }
    // Den Kunden gibt es schon, nur das Auto ist neu
    K = p.neu.kunde ? (await gibt('kunde', p.neu.kunde.id)) || p.neu.kunde : await anlegen('kunde', p.ids.kunde, {
      typ: p.neu.firmenname ? 'gewerbe' : 'privat', nachname: p.neu.nachname || null, vorname: p.neu.vorname || null, firmenname: p.neu.firmenname || null,
      strasse: p.neu.strasse || null, plz: p.neu.plz || null, ort: p.neu.ort || null, land: p.neu.land || 'DE', mobil: p.neu.mobil || null, email: p.neu.email?.trim() || null,
    })
    // Halterwechsel: Eintrag beim Vorbesitzer stilllegen, er behält seine Historie
    if (p.neu.vorher?.length && !a?.unterschrieben_am) await q(supabase.from('fahrzeug').update({ aktiv: false }).in('id', p.neu.vorher).neq('id', p.ids.fahrzeug))
    FZ = await anlegen('fahrzeug', p.ids.fahrzeug, {
      kunde_id: K.id, kennzeichen: p.neu.kennzeichen?.toUpperCase() || null, fin: finKern(p.neu.fin).length === 17 ? finKern(p.neu.fin) : null,
      hsn: p.neu.hsn?.length === 4 ? p.neu.hsn : null, tsn: p.neu.tsn?.slice(0, 3).length === 3 ? p.neu.tsn.slice(0, 3) : null,
      marke: p.neu.marke || null, modell: p.neu.modell || null, kraftstoff: p.neu.kraftstoff || null,
      erstzulassung: p.neu.erstzulassung || null, naechste_hu: p.neu.naechste_hu || null,
    })
  }
  const mehr = p.neu ? scheinDaten(p.neu) : p.schein?.id === FZ.id ? p.schein.daten : {}
  if (!a?.unterschrieben_am) await scheinSichern(supabase, FZ.id, mehr)
  const felder = { ...p.felder, kunde_id: K.id, fahrzeug_id: FZ.id }
  if (a?.unterschrieben_am) return { auftrag: a, K, FZ }          // schon komplett gespeichert
  if (!a) a = await q(supabase.from('auftrag').insert({ ...felder, id: auftragId, annahme_am: p.zeit }).select().single())
  else a = await q(supabase.from('auftrag').update({ ...felder, annahme_am: p.zeit }).eq('id', auftragId).select().single())

  // Fotos (vor der Unterschrift – danach sind Annahmefotos geschützt)
  const da = new Set((await q(supabase.from('auftrag_foto').select('id').eq('auftrag_id', a.id))).map((f) => f.id))
  const neueFotos = p.fotos.filter((f) => f.bild && !da.has(f.id))
  for (const f of neueFotos) await q(supabase.from('auftrag_foto').insert({ ...f, auftrag_id: a.id }))
  if (p.ohneBildText) {
    await rpc('auftrag_notiz', { p_auftrag: a.id, p_zeile: p.ohneBildText })
  }
  if (p.pakete?.length) {
    const [pos, pk] = await Promise.all([
      q(supabase.from('auftragsposition').select('bezeichnung').eq('auftrag_id', a.id)),
      q(supabase.from('paket').select('id, name').in('id', p.pakete)),
    ])
    for (const x of pk) if (!pos.some((y) => y.bezeichnung.startsWith(x.name))) await rpc('paket_einfuegen', { p_auftrag: a.id, p_paket: x.id })
  }
  // Zusagen werden Positionen, „überlegt noch“ wird eine Freigabe-Anfrage
  let freigaben = []
  if (p.durchsicht) {
    await rpc('check_speichern', { p_auftrag: a.id, p_art: 'annahme', p_punkte: p.durchsicht.punkte, p_angebote: p.durchsicht.angebote })
    freigaben = await q(supabase.from('freigabe').select('*').eq('auftrag_id', a.id).eq('status', 'offen'))
  }
  a = await q(supabase.from('auftrag').update({ unterschrift: p.sig, unterschrift_name: p.sigName, unterschrieben_am: p.zeit }).eq('id', a.id).select().single())
  if (p.kmZahl) await kmAnsFahrzeug(FZ.id, p.kmZahl)
  return { auftrag: a, K, FZ, freigaben }
}
