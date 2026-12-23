/**
 * Ändern oder Löschen ohne Treffer ist für die Datenbank kein Fehler: Hat ein Kollege den Eintrag gerade gelöscht oder
 * weiterbearbeitet, stünde trotzdem „Gespeichert“ da. Diese Schicht lässt bei Änderungen an genau einem Eintrag (id=eq.…)
 * die Treffer zählen und macht aus null Treffern eine verständliche Meldung. Wer sich die Zeilen zurückgeben lässt
 * (.select()), prüft selbst.
 */
export const NICHT_GEAENDERT = 'Nicht gespeichert: Der Eintrag wurde inzwischen auf einem anderen Gerät geändert oder gelöscht, oder du darfst ihn nicht ändern. Bitte die Seite neu laden.'
export const NICHT_GELOESCHT = 'Nicht gelöscht: Der Eintrag ist schon weg, oder du darfst ihn nicht löschen. Bitte die Seite neu laden.'

export const mitTreffer = (basis) => async (ziel, opt) => {
  const art = opt?.method
  if (art !== 'PATCH' && art !== 'DELETE') return basis(ziel, opt)
  const url = new URL(typeof ziel === 'string' ? ziel : ziel.href || ziel.url)
  const headers = new Headers(opt.headers), prefer = headers.get('prefer') || ''
  if (!url.pathname.startsWith('/rest/v1/') || !(url.searchParams.get('id') || '').startsWith('eq.') || prefer.includes('return=representation')) return basis(ziel, opt)
  if (!prefer.includes('count=')) headers.set('prefer', [prefer, 'count=exact'].filter(Boolean).join(','))
  const antwort = await basis(ziel, { ...opt, headers })
  if (!antwort.ok || !/\/0$/.test(antwort.headers.get('content-range') || '')) return antwort
  return new Response(JSON.stringify({ message: art === 'DELETE' ? NICHT_GELOESCHT : NICHT_GEAENDERT, code: 'KEIN_TREFFER', details: null, hint: null }), { status: 409, headers: { 'content-type': 'application/json' } })
}
