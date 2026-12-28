import { seitenRecht } from './rechte.js'
import { menueOrdnen } from './ordnung.js'

/** Navigation – eine Quelle für Seitenleiste (PC) und „Mehr“-Seite (Handy). zu: Gruppe ist in der Seitenleiste anfangs eingeklappt */
export const NAV = [
  { links: [['/', 'home', 'Übersicht'], ['/neues', 'glocke', 'Neuigkeiten'], ['/plan', 'plan', 'Terminplan'], ['/checkin', 'checkin', 'Check-in'], ['/scannen', 'barcode', 'Scannen'], ['/stempeluhr', 'uhr', 'Stempeluhr']] },
  { gruppe: 'Vorgänge', links: [['/vorgaenge', 'inventur', 'Alle Vorgänge'], ['/vorgaenge?art=angebote', 'kalk', 'Angebote'], ['/auftraege', 'auftrag', 'Aufträge'], ['/rechnungen', 'rechnung', 'Rechnungen'], ['/mahnwesen', 'mahnung', 'Mahnwesen']] },
  { gruppe: 'Werkstatt', links: [['/halle', 'handy', 'Halle'], ['/mobil', 'handy', 'Mobil-Cockpit'], ['/leitstand', 'auftrag', 'Leitstand'], ['/leihwagen', 'lkw', 'Leihwagen']] },
  { gruppe: 'Kunden', links: [['/kunden', 'kunden', 'Kunden & Fahrzeuge'], ['/reifenhotel', 'reifen', 'Reifenhotel'], ['/kundenbindung', 'herz', 'Kunden binden']] },
  { gruppe: 'Büro', zu: true, links: [['/tagesabschluss', 'kalk', 'Tagesabschluss'], ['/team', 'kunden', 'Team'], ['/nachweise', 'hu', 'Nachweise'], ['/dokumente', 'inventur', 'Dokumente'], ['/chat', 'chat', 'Chat'], ['/tickets', 'ticket', 'Tickets']] },
  { gruppe: 'Geld', zu: true, links: [['/bank', 'bank', 'Bank'], ['/nachkalkulation', 'kalk', 'Nachkalkulation'], ['/kooperation', 'koop', 'Kooperation'], ['/hu', 'hu', 'HU-Abrechnung']] },
  { gruppe: 'Lager', zu: true, links: [['/lager', 'paket', 'Lagerbestand'], ['/artikel', 'artikel', 'Artikel & Preise'], ['/inventur', 'inventur', 'Inventur'], ['/pakete', 'paket', 'Speisekarte & Pakete']] },
  { gruppe: 'Einkauf', zu: true, links: [['/bestellungen', 'bestellung', 'Bestellungen'], ['/wareneingang', 'lkw', 'Wareneingang'], ['/teile-zuordnen', 'lkw', 'Teile zuordnen'], ['/posteingang', 'posteingang', 'Posteingang'], ['/lieferanten', 'lieferant', 'Lieferanten'], ['/retouren', 'bestellung', 'Rückgabe & Altteile']] },
  { gruppe: 'System', zu: true, links: [['/steuerberater', 'steuer', 'Steuerberater'], ['/datenuebernahme', 'import', 'Datenübernahme'], ['/datenschutz', 'hu', 'Datenschutz'], ['/einstellungen', 'einstellungen', 'Einstellungen']] },
]
export const UNTEN = [['/', 'home', 'Übersicht'], ['/halle', 'handy', 'Halle'], ['/plan', 'plan', 'Plan'], ['/rechnungen', 'rechnung', 'Rechnungen']]

/** Menü ohne Bereiche, für die das Recht fehlt */
export const navFuer = (darf, menue) => menueOrdnen(NAV, menue).map((g) => ({ ...g, links: g.links.filter(([to]) => darf(seitenRecht(to))) })).filter((g) => g.links.length)

/** Die vier Punkte unten am Handy: eigene Wahl oder Standard. Ohne Recht steht dort die Stempeluhr */
export const untenFuer = (darf, menue) => {
  const alle = new Map([...NAV.flatMap((g) => g.links), ...UNTEN].map((l) => [l[0], l]))
  const eigen = menue?.unten?.length === 4 && menue.unten.every((p) => alle.has(p)) ? menue.unten.map((p) => alle.get(p)) : UNTEN
  return eigen.map((l) => (darf(seitenRecht(l[0])) ? l : ['/stempeluhr', 'uhr', 'Stempeluhr'])).filter((l, i, a) => a.findIndex((x) => x[0] === l[0]) === i)
}

/** Auf- und zugeklappte Gruppen der Seitenleiste, je Gerät: { Name: true (offen) | false (zu) } */
const ZU = 'werkstatt-menue-gruppen'
export const menueZuLesen = () => {
  try { const o = JSON.parse(localStorage.getItem(ZU)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} }
}
export const menueZuSchreiben = (o) => { try { localStorage.setItem(ZU, JSON.stringify(o)) } catch { /* gilt dann bis zum Schließen */ } }
export const gruppeOffen = (g, eigen) => (typeof eigen?.[g.gruppe] === 'boolean' ? eigen[g.gruppe] : !g.zu)
