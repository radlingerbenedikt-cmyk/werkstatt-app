// Bremsflüssigkeit: wann ist sie fällig? Steht als Wartung am Fahrzeug (aus dem Etikett oder von Hand eingetragen).
export const BREMSE = 'Bremsflüssigkeit'
export const istBremse = (t) => /bremsfl(ü|ue)ssigkeit/i.test(t || '')
/** „Bremsflüssigkeit geprüft“ ist kein Wechsel */
export const bremseGewechselt = (t) => istBremse(t) && !/bremsfl(ü|ue)ssigkeit\s*(ge)?(prüf|pruef|test|mess|kontroll)/i.test(t)
/** Annahme-Zeitpunkte aller Aufträge, in denen gewechselt wurde */
export const bremseWechsel = (auftraege = []) => auftraege.filter((a) => a.status !== 'storniert' && (a.auftragsposition || []).some((p) => bremseGewechselt(p.bezeichnung))).map((a) => a.annahme_am)
const TAG = 86400000

/** Neuester eingetragener Termin. gemacht: Annahme-Zeitpunkte von Aufträgen mit Wechsel; ist einer neuer als der Eintrag, ist dieser überholt */
export function bremseTermin(wartung = [], gemacht = []) {
  const n = wartung.filter((w) => istBremse(w.arbeit) && w.faellig_am).sort((a, b) => b.erstellt_am.localeCompare(a.erstellt_am))[0]
  if (!n || gemacht.some((z) => new Date(z) > new Date(n.erstellt_am))) return null
  return n.faellig_am
}

/** Fällig oder in höchstens `voraus` Tagen fällig */
export const bremseBald = (am, heute, voraus = 60) => !!am && (Date.parse(am) - Date.parse(heute)) / TAG <= voraus

/**
 * Zeilen für „Kunden binden“, gleich aufgebaut wie die übrigen Erinnerungen.
 * Bis 42 Tage vorher, höchstens ein Jahr überfällig: Danach sagt der alte Eintrag nichts mehr.
 */
export function bremseErinnerungen({ wartung, fahrzeuge, auftraege = [], gesendet = [], heute }) {
  const schon = new Set(gesendet), jeAuto = new Map(), arbeit = new Map()
  const dazu = (m, k, v) => m.set(k, [...(m.get(k) || []), v])
  for (const w of wartung) dazu(jeAuto, w.fahrzeug_id, w)
  for (const a of auftraege) dazu(arbeit, a.fahrzeug_id, a)
  return fahrzeuge.flatMap((f) => {
    const k = f.kunde, am = bremseTermin(jeAuto.get(f.id), bremseWechsel(arbeit.get(f.id))), bezug = `bremse:${f.id}:${am}`
    if (!am || !f.aktiv || !k?.aktiv || !k.erinnerung_ok || schon.has(bezug) || !bremseBald(am, heute, 42) || Date.parse(heute) - Date.parse(am) > 365 * TAG) return []
    return [{ typ: 'bremse', kunde_id: k.id, fahrzeug_id: f.id, datum: am, bezug, info: `${BREMSE} fällig ${am.slice(5, 7)}/${am.slice(0, 4)}`,
      kunde: k.anzeigename, anrede: k.anrede, vorname: k.vorname, nachname: k.nachname, firmenname: k.firmenname, email: k.email, telefon: k.mobil || k.telefon,
      kennzeichen: f.kennzeichen, fahrzeug: [f.marke, f.modell].filter(Boolean).join(' '), portal_token: k.portal_token }]
  })
}
