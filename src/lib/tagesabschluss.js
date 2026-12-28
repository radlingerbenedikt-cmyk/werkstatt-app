// Tagesabschluss: Was war heute, was ist noch offen? Reine Logik, testbar. Kein Kassenabschluss.
export const ZAHLART = { bar: 'Bar', karte: 'Karte', ueberweisung: 'Überweisung', verrechnung: 'Verrechnung' }
const summe = (l, k) => Math.round(l.reduce((s, x) => s + Number(x[k] || 0), 0) * 100) / 100

export function geldHeute(rechnungen, zahlungen) {
  return {
    anzahl: rechnungen.filter((r) => r.typ === 'rechnung').length, stornos: rechnungen.filter((r) => r.typ === 'storno').length,
    netto: summe(rechnungen, 'summe_netto'), brutto: summe(rechnungen, 'summe_brutto'), bezahlt: summe(zahlungen, 'betrag'),
    arten: Object.keys(ZAHLART).map((art) => [ZAHLART[art], summe(zahlungen.filter((z) => z.art === art), 'betrag')]).filter(([, b]) => b !== 0),
  }
}
/** Offene Punkte vor Feierabend: [{ text, ziel, zahl }]. null = konnte nicht geladen werden und fehlt deshalb nicht stillschweigend */
export function offenePunkte({ uhren, fertigOhneNachricht, fertigOhneRechnung, entwuerfe, teileRot, erinnern }) {
  const l = [
    [uhren, 'Uhr läuft noch', 'Uhren laufen noch', '/stempeluhr'],
    [fertigOhneNachricht, 'Auto ist fertig, der Kunde weiß es noch nicht', 'Autos sind fertig, die Kunden wissen es noch nicht', '/halle'],
    [fertigOhneRechnung, 'fertiges Auto hat noch keine Rechnung', 'fertige Autos haben noch keine Rechnung', '/auftraege'],
    [entwuerfe, 'Rechnung ist noch ein Entwurf', 'Rechnungen sind noch Entwürfe', '/rechnungen'],
    [teileRot, 'Termin hat noch nicht bestellte Teile', 'Termine haben noch nicht bestellte Teile', '/bestellungen?r=auftraege'],
    [erinnern, 'Kunde ist noch nicht an den Termin erinnert', 'Kunden sind noch nicht an den Termin erinnert', '/plan?r=erinnern'],
  ]
  return l.filter(([n]) => n > 0).map(([n, eins, viele, ziel]) => ({ zahl: n, text: `${n} ${n === 1 ? eins : viele}`, ziel }))
}
