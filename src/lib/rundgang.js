/** Rundgang durch die Demo: ein Auto vom Termin bis zur Rechnung */
export const RUNDGANG = [
  { ziel: '/plan?r=anfragen', icon: 'plan', titel: 'Termin bestätigen', text: 'Kunden haben online angefragt. Tippe auf „Übernehmen“, dann entsteht der Auftrag von selbst.' },
  { ziel: '/checkin', icon: 'checkin', titel: 'Fahrzeug annehmen', text: 'Tippe zum Beispiel RO-MM 123 ein und wähle das Auto aus. Schäden, Kilometerstand und Unterschrift erfasst du direkt am Auto.' },
  { ziel: '/halle', icon: 'handy', titel: 'In der Halle arbeiten', text: 'Öffne einen Auftrag weiter unten. Mit großen Knöpfen startest du die Zeit, machst Fotos und meldest das Auto fertig.' },
  { ziel: '/teile-zuordnen', icon: 'artikel', titel: 'Teile zuordnen', text: 'Zieh ein Teil auf den passenden Auftrag. Jedes Ziehen fügt ein Stück hinzu, eine Meldung zeigt, was wohin ging.' },
  { ziel: '/auftraege', icon: 'auftrag', titel: 'Auftrag prüfen', text: 'Öffne einen Auftrag: Arbeit, Teile und Preise stehen zusammen und werden dort zur Rechnung.' },
  { ziel: '/rechnungen', icon: 'rechnung', titel: 'Rechnung ansehen', text: 'Öffne eine Rechnung und sieh sie dir als PDF an. Zahlung und Mahnung laufen von hier weiter.' },
]
export const RUNDGANG_KEY = 'werkstatt.demo.rundgang.v1'

/** Gespeicherter Stand: null = läuft nicht, sonst Schrittnummer ab 0 */
export function leseSchritt(storage) {
  try {
    const roh = storage.getItem(RUNDGANG_KEY)
    if (roh == null || !/^\d+$/.test(roh)) return null
    const n = Number(roh)
    return n < RUNDGANG.length ? n : null
  } catch { return null }
}
export function merkeSchritt(storage, n) {
  try { n == null ? storage.removeItem(RUNDGANG_KEY) : storage.setItem(RUNDGANG_KEY, String(n)) } catch { /* Rundgang geht auch ohne Speicher */ }
}
