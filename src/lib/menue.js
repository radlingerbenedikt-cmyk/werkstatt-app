import { seitenRecht } from './rechte.js'
import { menueOrdnen } from './ordnung.js'

/** Navigation – eine Quelle für Seitenleiste (PC) und „Mehr“-Seite (Handy) */
export const NAV = [
  { links: [['/', 'home', 'Übersicht'], ['/neues', 'glocke', 'Neuigkeiten'], ['/stempeluhr', 'uhr', 'Stempeluhr'], ['/scannen', 'barcode', 'Scannen'], ['/halle', 'handy', 'Halle'], ['/mobil', 'handy', 'Mobil-Cockpit'], ['/leitstand', 'auftrag', 'Leitstand'], ['/plan', 'plan', 'Terminplan'], ['/checkin', 'checkin', 'Check-in'], ['/vorgaenge', 'rechnung', 'Vorgänge', 'Angebote Aufträge Rechnungen'], ['/leihwagen', 'lkw', 'Leihwagen'], ['/dokumente', 'inventur', 'Dokumente'], ['/chat', 'chat', 'Chat'], ['/tickets', 'ticket', 'Tickets']] },
  { gruppe: 'Kunden', links: [['/kunden', 'kunden', 'Kunden & Fahrzeuge'], ['/reifenhotel', 'reifen', 'Reifenhotel'], ['/kundenbindung', 'herz', 'Kunden binden']] },
  { gruppe: 'Geld', links: [['/bank', 'bank', 'Bank'], ['/mahnwesen', 'mahnung', 'Mahnwesen'], ['/nachkalkulation', 'kalk', 'Nachkalkulation'], ['/kooperation', 'koop', 'Kooperation'], ['/hu', 'hu', 'HU-Abrechnung']] },
  { gruppe: 'Lager & Einkauf', links: [['/artikel', 'artikel', 'Artikel & Lager'], ['/bestellungen', 'bestellung', 'Bestellungen'], ['/retouren', 'bestellung', 'Retouren & Altteilpfand'], ['/wareneingang', 'lkw', 'Wareneingang'], ['/teile-zuordnen', 'lkw', 'Teile zuordnen'], ['/posteingang', 'posteingang', 'Posteingang'], ['/lieferanten', 'lieferant', 'Lieferanten'], ['/inventur', 'inventur', 'Inventur'], ['/pakete', 'paket', 'Speisekarte & Pakete']] },
  { gruppe: 'System', links: [['/steuerberater', 'steuer', 'Steuerberater'], ['/datenuebernahme', 'import', 'Datenübernahme'], ['/datenschutz', 'hu', 'Datenschutz'], ['/einstellungen', 'einstellungen', 'Einstellungen']] },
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
