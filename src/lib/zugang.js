/**
 * Auswertung von rpc('zugang_ich') (Migration 054) für die Anzeige.
 * Durchgesetzt wird der Zugang in der Datenbank; die App zeigt nur einen verständlichen Hinweis.
 * Deshalb im Zweifel 'frei': Fehlt 054 noch (PGRST202) oder ist das Gerät offline, läuft die App wie bisher.
 * @returns {'frei'|'gesperrt'}
 */
export function zugangAuswerten({ data, error } = {}) {
  if (error) return error.code === '42501' ? 'gesperrt' : 'frei'
  return data?.freigeschaltet === false ? 'gesperrt' : 'frei'
}

/** Kontenliste sortiert: wartende zuerst; mit lesbarem Status */
export function kontenAnzeige(konten = []) {
  return [...konten]
    .sort((a, b) => Number(a.freigeschaltet) - Number(b.freigeschaltet) || String(a.angelegt).localeCompare(String(b.angelegt)))
    .map((k) => ({ ...k, status: k.freigeschaltet ? 'freigeschaltet' : 'wartet' }))
}
