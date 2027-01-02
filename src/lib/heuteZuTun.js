import { isoDatum } from './format.js'

const mz = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`

/** Aufgabenliste für den Tagesstart: nur was wirklich ansteht, Dringendes zuerst. heute: muss heute sein, sonst „Wenn Zeit ist“ */
export function heuteZuTun({ tag, auftraege = [], anfragen = [], mahn = [], ueberfaellig = [], skonto = [], bank = [], nachbestellen = [], hu = [], altteile = 0, appFehler = 0, datenschutz = 0, loeschen = 0, widerrufe = 0, erinnerungen = 0, terminErinnern = 0, sicherungFaellig = false, nachtsicherung = null, teile = 0, pflichten = 0 }) {
  const termine = auftraege.filter((a) => a.status === 'angenommen' && a.termin && isoDatum(new Date(a.termin)) === tag).length
  const fertig = auftraege.filter((a) => a.status === 'fertig').length
  const mahnungen = mahn.filter((m) => m.naechste_stufe).length
  const skontoBald = skonto.filter((s) => s.tage_rest >= 0 && s.tage_rest <= 7).length
  const l = []
  const neu = (zahl, ton, icon, text, sub, ziel) => { if (zahl) l.push({ ton: ton === 'heute' ? 'normal' : ton, heute: ton !== 'normal', icon, text, sub, ziel }) }
  neu(anfragen.length, 'dringend', 'plan', mz(anfragen.length, 'Terminanfrage', 'Terminanfragen') + ' bestätigen', 'Kunden warten auf eine Antwort', '/plan?r=anfragen')
  if (mahnungen) neu(mahnungen, 'dringend', 'mahnung', mz(mahnungen, 'Mahnung', 'Mahnungen') + ' verschicken', 'Zahlungsziel überschritten', '/mahnwesen')
  else neu(ueberfaellig.length, 'dringend', 'rechnung', mz(ueberfaellig.length, 'Rechnung', 'Rechnungen') + ' überfällig', 'Zahlungseingang prüfen', '/mahnwesen')
  neu(teile, 'dringend', 'paket', `Teile fehlen für ${mz(teile, 'Termin', 'Termine')}`, 'Heute oder am nächsten Arbeitstag, noch nicht bestellt', '/bestellungen?r=auftraege')
  neu(skontoBald, 'dringend', 'lieferant', mz(skontoBald, 'Lieferantenrechnung', 'Lieferantenrechnungen') + ' mit Skonto', 'Frist endet in den nächsten 7 Tagen', '/wareneingang')
  neu(widerrufe, 'dringend', 'hu', mz(widerrufe, 'Widerruf', 'Widerrufe') + ' bearbeiten', 'Eingang bestätigen und Arbeit stoppen', '/datenschutz?r=widerruf')
  neu(datenschutz, 'dringend', 'hu', mz(datenschutz, 'Datenschutz-Vorgang', 'Datenschutz-Vorgänge') + ' bearbeiten', 'Frist endet in den nächsten 14 Tagen', '/datenschutz')
  neu(nachtsicherung ? 1 : 0, 'dringend', 'import', 'Nachtsicherung prüfen', nachtsicherung, '/einstellungen?b=sicherung')
  neu(terminErinnern, 'heute', 'plan', mz(terminErinnern, 'Kunde', 'Kunden') + ' an den Termin erinnern', 'Bis zum nächsten Arbeitstag', '/plan?r=erinnern')
  neu(termine, 'heute', 'checkin', mz(termine, 'Fahrzeug', 'Fahrzeuge') + ' heute annehmen', 'Zum Check-in', '/checkin')
  neu(fertig, 'heute', 'auftrag', mz(fertig, 'Fahrzeug', 'Fahrzeuge') + ' abholbereit', 'Übergeben und abrechnen', '/halle')
  neu(bank.length, 'normal', 'bank', mz(bank.length, 'Bankbuchung', 'Bankbuchungen') + ' zuordnen', 'Zahlungen den Rechnungen zuweisen', '/bank')
  neu(nachbestellen.length, 'normal', 'artikel', mz(nachbestellen.length, 'Artikel', 'Artikel') + ' nachbestellen', 'Mindestbestand unterschritten', '/bestellungen')
  neu(altteile, 'normal', 'paket', mz(altteile, 'Altteil', 'Altteile') + ' zurückgeben', 'Pfand vom Händler holen', '/retouren')
  neu(hu.length, 'normal', 'hu', mz(hu.length, 'Kunde', 'Kunden') + ' wegen HU anrufen', 'Fällig in den nächsten 30 Tagen', '/kundenbindung')
  neu(erinnerungen, 'normal', 'herz', mz(erinnerungen, 'Kunde', 'Kunden') + ' erinnern', 'Service, Reifen oder Bewertung', '/kundenbindung')
  neu(pflichten, 'normal', 'hu', mz(pflichten, 'Prüfung oder Nachweis', 'Prüfungen und Nachweise') + ' fällig', 'Überfällig oder in den nächsten 30 Tagen', '/nachweise')
  neu(appFehler, 'normal', 'einstellungen', mz(appFehler, 'App-Fehler', 'App-Fehler') + ' ansehen', 'Bitte an den Entwickler weitergeben', '/einstellungen?b=sicherung')
  neu(loeschen, 'normal', 'hu', mz(loeschen, 'Eintrag', 'Einträge') + ' über der Löschfrist', 'Datenschutz: ansehen und löschen', '/datenschutz?r=fristen')
  neu(sicherungFaellig, 'normal', 'import', 'Datensicherung erstellen', 'Die letzte außerhalb von Supabase ist zu lange her', '/einstellungen?b=sicherung')
  return l
}
