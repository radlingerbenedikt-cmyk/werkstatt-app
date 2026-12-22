/**
 * Auswertung von rpc('zugang_ich') (Migration 054) für die Anzeige.
 * Durchgesetzt wird der Zugang in der Datenbank; die App zeigt nur einen verständlichen Hinweis.
 * Deshalb im Zweifel 'frei': Fehlt 054 noch (PGRST202) oder ist das Gerät offline, läuft die App wie bisher.
 * 'code' / 'einrichten': zweite Anmeldestufe fehlt (Migration 065).
 * 'beendet': Anmeldung wurde aus der Ferne beendet (Migration 067).
 * 'notsperre' / 'zeit': Notsperre an oder außerhalb der Zugangszeiten (Migration 073).
 * @returns {'notsperre'|'zeit'|'frei'|'gesperrt'|'code'|'einrichten'|'beendet'}
 */
export function zugangAuswerten({ data, error } = {}) {
  if (error) return error.code === '42501' ? 'gesperrt' : 'frei'
  if (data?.freigeschaltet !== false) return 'frei'
  if (data.sitzung === 'beendet') return 'beendet'
  if (['notsperre', 'zeit'].includes(data.sperre)) return data.sperre
  return ['code', 'einrichten'].includes(data.zwei_faktor) ? data.zwei_faktor : 'gesperrt'
}

/** Kontenliste sortiert: wartende zuerst; mit lesbarem Status */
export function kontenAnzeige(konten = []) {
  return [...konten]
    .sort((a, b) => Number(a.freigeschaltet) - Number(b.freigeschaltet) || String(a.angelegt).localeCompare(String(b.angelegt)))
    .map((k) => ({ ...k, status: k.freigeschaltet ? 'freigeschaltet' : 'wartet' }))
}

/** Lesbarer Gerätename aus der Browser-Kennung */
export function geraetName(ua) {
  const t = String(ua || '')
  const b = [['Edg', 'Edge'], ['OPR', 'Opera'], ['SamsungBrowser', 'Samsung Internet'], ['Firefox', 'Firefox'], ['FxiOS', 'Firefox'], ['CriOS', 'Chrome'], ['Chrome', 'Chrome'], ['Safari', 'Safari']].find(([k]) => t.includes(k))?.[1]
  const s = [['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Android', 'Android'], ['Windows', 'Windows'], ['Mac OS', 'Mac'], ['Linux', 'Linux']].find(([k]) => t.includes(k))?.[1]
  return [b, s].filter(Boolean).join(' auf ') || 'Unbekanntes Gerät'
}
/** Zeiten der Anmeldetabelle kommen teils ohne Zeitzone; gemeint ist dann UTC */
export const alsUtc = (z) => (!z ? null : /(Z|[+-]\d\d(:?\d\d)?)$/.test(z) ? z : `${z}Z`)

/** Freigeschaltete Konten, die sich seit 90 Tagen nicht angemeldet haben: vergessene Zugänge sind ein beliebter Einstieg */
export const ruht = (k, jetzt = Date.now()) => !!k.freigeschaltet && !k.ich && jetzt - Date.parse(k.letzte_anmeldung || k.freigeschaltet_am || '') > 90 * 86400000

export const TAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
/** Zugangszeiten in Worten: „Mo, Di, Fr von 07:00 bis 18:00 Uhr“ */
export const zeitenText = (d) => (d?.zeit_von ? `${[...(d.zeit_tage || [])].sort().map((t) => TAGE[t - 1]).join(', ')} von ${d.zeit_von} bis ${d.zeit_bis} Uhr` : 'jederzeit')
