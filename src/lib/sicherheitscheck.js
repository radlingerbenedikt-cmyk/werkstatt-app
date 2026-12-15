/**
 * Prüft die Auth-Einstellungen des Supabase-Projekts über den öffentlichen Endpunkt
 * /auth/v1/settings. Alle Datenbankrechte hängen an der Rolle „authenticated“ –
 * wer sich selbst registrieren oder anonym anmelden kann, sähe also alle Firmendaten.
 *
 * @returns {Promise<string[] | null>} Liste der Probleme (leer = alles gut), null = nicht prüfbar
 */
export async function authRisiken(url, key, fetchFn = fetch) {
  if (!url || !key) return null
  let s
  try {
    const res = await fetchFn(`${String(url).replace(/\/+$/, '')}/auth/v1/settings`, { headers: { apikey: key } })
    if (!res.ok) return null
    s = await res.json()
  } catch {
    return null
  }
  if (!s || typeof s !== 'object') return null
  const probleme = []
  if (s.disable_signup !== true) {
    probleme.push('Selbstregistrierung ist eingeschaltet: Jeder kann sich ein Konto anlegen und alle Daten sehen. Supabase → Authentication → Sign In / Providers → „Allow new users to sign up“ ausschalten.')
  }
  if (s.external?.anonymous_users === true) {
    probleme.push('Anonyme Anmeldung ist eingeschaltet: Anonyme Nutzer hätten vollen Datenzugriff. Supabase → Authentication → Sign In / Providers → „Allow anonymous sign-ins“ ausschalten.')
  }
  return probleme
}
