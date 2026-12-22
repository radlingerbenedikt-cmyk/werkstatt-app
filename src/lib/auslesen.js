/**
 * Verständlicher Grund, warum das automatische Auslesen (Edge Function „lieferschein-lesen“) nicht ging, sonst null.
 * Fehlt die Funktion in Supabase, blockt der Browser schon die Voranfrage; supabase-js meldet dann nur englisch „Failed to send a request“.
 */
export async function ausleseFehler(error, data) {
  if (!error) return data?.error ? 'Auslesen fehlgeschlagen: ' + data.error : null
  const status = error.context?.status
  const grund = (await error.context?.json?.().catch(() => null))?.error
  if (grund) return 'Auslesen fehlgeschlagen: ' + grund
  if (status === 401 || status === 403) return 'Auslesen nicht erlaubt. Bitte neu anmelden.'
  if (status && status !== 404) return `Das automatische Auslesen ist gerade gestört (Fehler ${status}). Bitte von Hand eintragen.`
  return 'Das automatische Auslesen antwortet nicht. Bitte von Hand eintragen. Klappt es nie, ist die Funktion „lieferschein-lesen“ in Supabase noch nicht eingerichtet.'
}
