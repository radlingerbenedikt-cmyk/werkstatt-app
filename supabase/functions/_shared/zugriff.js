/**
 * Zugriffsprüfung für Edge Functions – reine Logik ohne Deno-Abhängigkeit (lokal testbar).
 *
 * Supabase lässt mit der Standardeinstellung verify_jwt JEDEN gültigen JWT durch – auch den
 * öffentlichen anon-Schlüssel, der im Frontend steht. Ohne eigene Prüfung könnte also jeder,
 * der die Login-Seite öffnet, Mails über das Firmenpostfach verschicken oder KI-Guthaben
 * verbrauchen. Erlaubt sind deshalb nur:
 *  - angemeldete Benutzer (Token gehört zu einem echten Benutzerkonto), und
 *  - optional der Service-Schlüssel (Cron-Jobs und Database-Webhooks von Supabase).
 *
 * @param {string|null} authorization  Inhalt des Authorization-Headers
 * @param {{ serviceKeys?: (string|undefined)[], nutzerAusToken: (token: string) => Promise<{id: string}|null>, service?: boolean }} o
 * @returns {Promise<{ ok: true, art: 'nutzer'|'service', nutzer?: string } | { ok: false, grund: string }>}
 */
export async function pruefeZugriff(authorization, { serviceKeys = [], nutzerAusToken, service = false }) {
  const m = /^Bearer\s+(\S+)$/i.exec(String(authorization || '').trim())
  if (!m) return { ok: false, grund: 'Kein Anmelde-Token.' }
  const token = m[1]
  if (service && serviceKeys.some((k) => k && gleich(k, token))) return { ok: true, art: 'service' }
  let nutzer = null
  try {
    nutzer = await nutzerAusToken(token)
  } catch {
    nutzer = null
  }
  if (!nutzer?.id) return { ok: false, grund: 'Nicht angemeldet.' }
  return { ok: true, art: 'nutzer', nutzer: nutzer.id }
}

/** Vergleich in konstanter Zeit (kein Rückschluss auf den Schlüssel über die Antwortzeit) */
export function gleich(a, b) {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  let d = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] || 0) ^ (y[i] || 0)
  return d === 0
}

/** Mindestlänge für eigene Geheimschlüssel wie SICHERUNG_KEY (z. B. `openssl rand -hex 24` = 48 Zeichen) */
export const MIN_SCHLUESSEL = 32

/**
 * Prüft einen eigenen Schlüssel-Header (z. B. x-sicherung-key) gegen das Secret.
 * Fehlendes oder zu kurzes Secret sperrt die Funktion ganz (Fehlkonfiguration statt offenem Zugang).
 * @returns {{ ok: true } | { ok: false, status: number, grund: string }}
 */
export function pruefeSchluessel(header, secret) {
  if (!secret || secret.length < MIN_SCHLUESSEL) {
    return { ok: false, status: 503, grund: `Schlüssel nicht eingerichtet oder kürzer als ${MIN_SCHLUESSEL} Zeichen.` }
  }
  if (!header || !gleich(secret, header)) return { ok: false, status: 401, grund: 'Nicht erlaubt' }
  return { ok: true }
}
