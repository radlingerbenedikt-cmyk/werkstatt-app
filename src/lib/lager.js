/** Lagerbestand auswerten: rein, ohne Datenbank */
export const LAGER_FILTER = [['alle', 'Alle'], ['nachbestellen', 'Nachbestellen'], ['leer', 'Leer'], ['ohneplatz', 'Ohne Platz'], ['minus', 'Bestand prüfen']]
const passtZu = {
  alle: () => true,
  nachbestellen: (a) => !!a.nachbestellen,
  leer: (a) => Number(a.bestand) === 0,
  ohneplatz: (a) => !String(a.lagerplatz || '').trim() && Number(a.bestand) > 0,
  minus: (a) => Number(a.bestand) < 0,   // mehr verkauft als je gebucht
}
export const lagerFilter = (liste, k) => liste.filter(passtZu[k] || passtZu.alle)
export const lagerZahlen = (liste) => Object.fromEntries(LAGER_FILTER.map(([k]) => [k, lagerFilter(liste, k).length]))
/** Alle vergebenen Plätze, sortiert wie im Regal: A2 vor A10 */
export const lagerPlaetze = (liste) => [...new Set(liste.map((a) => String(a.lagerplatz || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
