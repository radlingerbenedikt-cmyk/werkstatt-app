/** Passwort-Regeln und Rückkehr aus der „Passwort vergessen“-Mail */
export const MIN_LAENGE = 12
export function passwortPruefen(neu, nochmal, email = '') {
  if (neu.length < MIN_LAENGE) return `Das Passwort braucht mindestens ${MIN_LAENGE} Zeichen. Tipp: drei oder vier Wörter hintereinander.`
  if (new Set(neu.toLowerCase()).size < 5) return 'Das Passwort ist zu einfach.'
  const name = email.split('@')[0].toLowerCase()
  if (name.length > 3 && neu.toLowerCase().includes(name)) return 'Das Passwort darf nicht deine E-Mail-Adresse enthalten.'
  if (neu !== nochmal) return 'Die beiden Eingaben sind verschieden.'
  return null
}
/** Supabase hängt das Ergebnis des Links an die Adresse: #access_token=…&type=recovery oder #error=… */
export function linkErgebnis(hash = '') {
  const p = new URLSearchParams(hash.replace(/^#\/?/, ''))
  if (p.get('type') === 'recovery' && p.get('access_token')) return 'neu'
  if (p.get('error_code') || p.get('error')) return 'abgelaufen'
  return null
}
export function passwortFehler(m = '') {
  if (/should be different/i.test(m)) return 'Bitte ein anderes als das bisherige Passwort wählen.'
  if (/weak|at least|leaked|pwned/i.test(m)) return 'Dieses Passwort ist zu schwach oder steht in bekannten Passwortlisten. Bitte ein anderes wählen.'
  if (/rate limit|security purposes|too many/i.test(m)) return 'Zu viele Versuche. Bitte ein paar Minuten warten.'
  if (/reauthentication|aal2/i.test(m)) return 'Bitte ab- und wieder anmelden und dann das Passwort ändern.'
  return m
}
