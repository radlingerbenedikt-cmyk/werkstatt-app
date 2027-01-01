import { seitenRecht } from './rechte.js'
import { ROLLEN, rolleFuer } from './rollen.js'
import { menueFest, menueKurz, menueOrdnen } from './ordnung.js'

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

/** Übersichtliches Menü: fünf Bereiche. Ein Punkt steht für mehrere verwandte Seiten, die oben als Reiter erscheinen. Jede Seite aus NAV kommt genau einmal vor */
export const BEREICHE = [
  ['Heute', [['home', 'Übersicht', ['/']], ['plan', 'Terminplan', ['/plan']], ['checkin', 'Check-in', ['/checkin']],
    ['auftrag', 'Vorgänge', ['/vorgaenge', '/vorgaenge?art=angebote', '/auftraege', '/rechnungen', '/mahnwesen']], ['chat', 'Nachrichten', ['/neues', '/chat', '/tickets']]]],
  ['Werkstatt', [['handy', 'Halle', ['/halle', '/leitstand', '/mobil']], ['uhr', 'Stempeluhr', ['/stempeluhr']], ['barcode', 'Scannen', ['/scannen']], ['lkw', 'Leihwagen', ['/leihwagen']]]],
  ['Kunden', [['kunden', 'Kunden & Fahrzeuge', ['/kunden', '/kundenbindung']], ['reifen', 'Reifenhotel', ['/reifenhotel']]]],
  ['Lager & Einkauf', [['paket', 'Lager', ['/lager', '/artikel', '/pakete', '/inventur']], ['bestellung', 'Einkauf', ['/bestellungen', '/wareneingang', '/teile-zuordnen', '/posteingang', '/lieferanten', '/retouren']]]],
  ['Büro', [['bank', 'Geld', ['/bank', '/tagesabschluss', '/nachkalkulation', '/kooperation', '/hu', '/steuerberater']], ['kunden', 'Team', ['/team', '/nachweise', '/dokumente']], ['einstellungen', 'Einstellungen', ['/einstellungen', '/datenschutz', '/datenuebernahme']]]],
]
const SEITE = new Map(NAV.flatMap((g) => g.links.map((l) => [l[0], l])))

/** Menü so, wie es angezeigt wird. Jeder Punkt: [Ziel, Symbol, Name, Suchwörter, Seiten darunter] */
export function menueFuer(darf, stand) {
  if (!menueKurz(stand)) return navFuer(darf, stand?.menue).map((g) => ({ ...g, links: g.links.map(([to, icon, text]) => [to, icon, text, '', [[to, text]]]) }))
  const weg = new Set((stand?.menue?.weg || []).filter((p) => !menueFest(p)))
  const zu = ROLLEN[rolleFuer(darf, stand)].zu
  return BEREICHE.map(([gruppe, punkte]) => ({ gruppe, zu: zu.includes(gruppe), links: punkte.map(([icon, name, pfade]) => {
    const seiten = pfade.filter((p) => darf(seitenRecht(p)) && !weg.has(p)).map((p) => [p, SEITE.get(p)[2]])
    return [seiten[0]?.[0], icon, name, seiten.map(([, n]) => n).join(' '), seiten]
  }).filter((l) => l[0]) })).filter((g) => g.links.length)
}
const VORGAENGE = BEREICHE[0][1][3][2].slice(0, 4)
/** Reiter über einer Seite: [Name des Punkts, [[Ziel, Name]]], sonst null. Auf Einzelseiten wie /auftraege/5 gibt es keine */
export function reiterFuer(darf, stand, pfad) {
  const hat = (l) => l.some(([p]) => p.split('?')[0] === pfad)
  const [name, l] = menueKurz(stand) ? menueFuer(darf, stand).flatMap((g) => g.links).filter((x) => hat(x[4])).map((x) => [x[2], x[4]])[0] || []
    : ['Vorgänge', VORGAENGE.filter((p) => darf(seitenRecht(p))).map((p) => [p, SEITE.get(p)[2]])]
  return l && l.length > 1 && hat(l) ? [name, l.map(([p, n]) => [p, p === '/vorgaenge' ? 'Alle' : n])] : null
}

/** Die vier Punkte unten am Handy: eigene Wahl oder Standard. Ohne Recht steht dort die Stempeluhr */
export const untenFuer = (darf, menue, standard = UNTEN.map(([p]) => p)) => {
  const alle = new Map([...NAV.flatMap((g) => g.links), ...UNTEN].map((l) => [l[0], l]))
  const eigen = menue?.unten?.length === 4 && menue.unten.every((p) => alle.has(p)) ? menue.unten.map((p) => alle.get(p)) : standard.map((p) => alle.get(p))
  return eigen.map((l) => (darf(seitenRecht(l[0])) ? l : ['/stempeluhr', 'uhr', 'Stempeluhr'])).filter((l, i, a) => a.findIndex((x) => x[0] === l[0]) === i)
}

/** Standard unten am Handy: im übersichtlichen Menü je Rolle */
export const untenStandard = (darf, stand) => (menueKurz(stand) ? ROLLEN[rolleFuer(darf, stand)].unten : undefined)

/** Auf- und zugeklappte Gruppen der Seitenleiste, je Gerät: { Name: true (offen) | false (zu) } */
const ZU = 'werkstatt-menue-gruppen'
export const menueZuLesen = () => {
  try { const o = JSON.parse(localStorage.getItem(ZU)); return o && typeof o === 'object' && !Array.isArray(o) ? o : {} } catch { return {} }
}
export const menueZuSchreiben = (o) => { try { localStorage.setItem(ZU, JSON.stringify(o)) } catch { /* gilt dann bis zum Schließen */ } }
export const gruppeOffen = (g, eigen) => (typeof eigen?.[g.gruppe] === 'boolean' ? eigen[g.gruppe] : !g.zu)
