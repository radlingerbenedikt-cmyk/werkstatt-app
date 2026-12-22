/**
 * Auswertung von rpc('zugang_ich') (Migration 054) für die Anzeige.
 * Durchgesetzt wird der Zugang in der Datenbank; die App zeigt nur einen verständlichen Hinweis.
 * Deshalb im Zweifel 'frei': Fehlt 054 noch (PGRST202) oder ist das Gerät offline, läuft die App wie bisher.
 * 'code' / 'einrichten': zweite Anmeldestufe fehlt (Migration 065).
 * 'beendet': Anmeldung wurde aus der Ferne beendet (Migration 067).
 * @returns {'frei'|'gesperrt'|'code'|'einrichten'|'beendet'}
 */
export function zugangAuswerten({ data, error } = {}) {
  if (error) return error.code === '42501' ? 'gesperrt' : 'frei'
  if (data?.freigeschaltet !== false) return 'frei'
  if (data.sitzung === 'beendet') return 'beendet'
  return ['code', 'einrichten'].includes(data.zwei_faktor) ? data.zwei_faktor : 'gesperrt'
}

/** Kontenliste sortiert: wartende zuerst; mit lesbarem Status */
export function kontenAnzeige(konten = []) {
  return [...konten]
    .sort((a, b) => Number(a.freigeschaltet) - Number(b.freigeschaltet) || String(a.angelegt).localeCompare(String(b.angelegt)))
    .map((k) => ({ ...k, status: k.freigeschaltet ? 'freigeschaltet' : 'wartet' }))
}
