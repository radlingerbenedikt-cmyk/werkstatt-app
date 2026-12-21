/** Automatisch abmelden, wenn am Gerät lange nichts passiert (Hallen-Tablet, verlorenes Handy). Einstellung je Gerät. */
export const STUFEN = [[15, '15 Minuten'], [60, '1 Stunde'], [240, '4 Stunden'], [720, '12 Stunden'], [10080, '7 Tage']]
export const STANDARD_MIN = 720
const K_MIN = 'werkstatt-leerlauf-min', K_ZEIT = 'werkstatt-aktiv'
const lies = (s, k) => { try { return Number(s?.getItem(k)) || 0 } catch { return 0 } }
const speicher = () => (typeof localStorage === 'undefined' ? null : localStorage)

export function leerlaufMinuten(s = speicher()) {
  const m = lies(s, K_MIN)
  return STUFEN.some(([x]) => x === m) ? m : STANDARD_MIN
}
export function leerlaufSetzen(min, s = speicher()) { try { s?.setItem(K_MIN, String(min)) } catch { /* egal */ } }
export function aktivMerken(jetzt = Date.now(), s = speicher()) { try { s?.setItem(K_ZEIT, String(jetzt)) } catch { /* egal */ } }

/** angemeldetAm zählt als Aktivität – sonst würde eine frische Anmeldung sofort wieder beendet */
export function leerlaufAbgelaufen({ jetzt = Date.now(), angemeldetAm, s = speicher() } = {}) {
  const letzte = Math.max(lies(s, K_ZEIT), Date.parse(angemeldetAm || '') || 0)
  return letzte > 0 && jetzt - letzte > leerlaufMinuten(s) * 60000
}
