// Was verschickt ist, ist verschickt: Scheitert danach nur der Vermerk, darf die App nicht „Fehler“ melden, sonst geht dieselbe Mail zweimal raus.

/**
 * senden() → Antwort des Versands, vermerken({ status, fehler?, nachricht_id? }) → speichert das Protokoll.
 * Ergebnis: { r, vermerkt }. Wirft nur, wenn der Versand selbst gescheitert ist.
 */
export async function mitVermerk(senden, vermerken, { versuche = 3, warten = (ms) => new Promise((ok) => setTimeout(ok, ms)) } = {}) {
  let r
  try { r = await senden() } catch (e) {
    await Promise.resolve().then(() => vermerken({ status: 'fehler', fehler: e.message })).catch(() => {})
    throw e
  }
  for (let i = 1; i <= versuche; i++) {
    try { await vermerken({ status: 'gesendet', nachricht_id: r?.id || null }); return { r, vermerkt: true } } catch { if (i < versuche) await warten(i * 700) }
  }
  return { r, vermerkt: false }
}

export const OHNE_VERMERK = 'Die E-Mail ist verschickt. Nur der Vermerk im Verlauf ließ sich nicht speichern. Bitte nicht noch einmal senden.'
