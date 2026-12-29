// Sitzung im Kundenportal merken: ohne Häkchen nur bis der Browser zugeht, mit Häkchen bis zum Ablauf. Je Link eine
const NAME = 'werkstatt-portal'
const lager = (w) => { try { return w === 'lang' ? localStorage : sessionStorage } catch { return null } }
const lies = (l) => { try { return JSON.parse(l?.getItem(NAME)) || {} } catch { return {} } }

export function sitzungLesen(link, jetzt = Date.now(), orte = [lager('kurz'), lager('lang')]) {
  for (const l of orte) { const s = lies(l)[link]; if (s?.sitzung && Date.parse(s.bis) > jetzt) return s.sitzung }
  return null
}
export function sitzungMerken(link, sitzung, bis, lang, jetzt = Date.now(), ort = lager(lang ? 'lang' : 'kurz')) {
  const alle = Object.fromEntries(Object.entries(lies(ort)).filter(([, s]) => Date.parse(s?.bis) > jetzt))
  try { ort?.setItem(NAME, JSON.stringify({ ...alle, [link]: { sitzung, bis } })) } catch { /* privater Modus: gilt bis zum Neuladen */ }
}
export function sitzungVergessen(link, orte = [lager('kurz'), lager('lang')]) {
  for (const l of orte) { const { [link]: _, ...rest } = lies(l); try { if (Object.keys(rest).length) l?.setItem(NAME, JSON.stringify(rest)); else l?.removeItem(NAME) } catch { /* nichts gemerkt */ } }
}
/** Womit weist sich dieser Kunde aus? Text für die Werkstatt */
export const nachweisText = (arten = []) => arten.includes('adresse') ? `Zum Öffnen gibt der Kunde seinen Namen, Postleitzahl und Hausnummer an${arten.includes('fin') ? ' oder das Ende der Fahrgestellnummer' : ''}.`
  : arten.includes('fin') ? 'Zum Öffnen gibt der Kunde die letzten vier Zeichen der Fahrgestellnummer an.' : null
