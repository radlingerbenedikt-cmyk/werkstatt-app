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
const rund = (n) => Math.round(n * 1000) / 1000   // 0,3 − 0,1 soll 0,2 sein
/** Eingabe → Lagerbewegung. bestand = Buchbestand in diesem Augenblick, nicht der von vorhin */
export function lagerMenge(art, wert, bestand) {
  if (wert === null || !Number.isFinite(wert)) throw new Error('Menge angeben')
  if (art === 'inventur' && wert < 0) throw new Error('Der gezählte Bestand kann nicht unter 0 liegen')
  const menge = rund(art === 'inventur' ? wert - bestand : art === 'korrektur' ? wert : -Math.abs(wert))
  if (menge === 0) throw new Error(art === 'inventur' ? 'Der Bestand stimmt schon, es gibt nichts zu buchen' : 'Keine Änderung')
  return menge
}
/** Alle vergebenen Plätze, sortiert wie im Regal: A2 vor A10 */
export const lagerPlaetze = (liste) => [...new Set(liste.map((a) => String(a.lagerplatz || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de', { numeric: true }))
