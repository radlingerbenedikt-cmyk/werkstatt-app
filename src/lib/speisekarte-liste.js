import { KAPITEL, KARTE } from './karte200.js'
// Arbeiten der Speisekarte: Vorschläge, Kapitel, Nummern. Reine Logik, testbar. Nur aus nachgeladenen Seiten einbinden (karte200.js ist groß).
export const GRUPPEN = [['arbeit', 'Arbeiten', 1], ['erschwernis', 'Erschwerter Aufwand', 40], ['kleinigkeit', 'Kleinigkeiten', 70]]

/** Vorschläge zum Übernehmen: [Nummer, Gruppe, Bezeichnung, Stunden] */
export const VORLAGE = [
  [1, 'arbeit', 'Ölwechsel', 0.5], [2, 'arbeit', 'Klimaservice', 1], [3, 'arbeit', 'Räder wechseln', 0.5], [4, 'arbeit', 'Reifen montieren und wuchten', 1],
  [5, 'arbeit', 'Bremse reinigen und gangbar machen', 0.5], [6, 'arbeit', 'Bremsflüssigkeit wechseln', 0.5], [7, 'arbeit', 'Batterie wechseln', 0.25],
  [8, 'arbeit', 'Fehlerspeicher auslesen', 0.25], [9, 'arbeit', 'Innenraumfilter wechseln', 0.25], [10, 'arbeit', 'Leuchtmittel wechseln', 0.25], [11, 'arbeit', 'Durchsicht zur Hauptuntersuchung', 0.5],
  [40, 'erschwernis', 'Erschwerter Ausbau', 0.5], [41, 'erschwernis', 'Radschraube fest, gelöst', 0.25], [42, 'erschwernis', 'Felgenschloss ohne Nuss geöffnet', 0.5],
  [43, 'erschwernis', 'Abgerissene Schraube ausgebohrt', 0.5], [44, 'erschwernis', 'Gewinde nachgeschnitten', 0.25], [45, 'erschwernis', 'Rad auf Nabe festgerostet, gelöst', 0.25], [46, 'erschwernis', 'Stecker oder Kabel instand gesetzt', 0.25],
  [70, 'kleinigkeit', 'Wasserablauf gereinigt', 0.25], [71, 'kleinigkeit', 'Reifendruck eingestellt, Sensoren angelernt', 0.25], [72, 'kleinigkeit', 'Flüssigkeiten geprüft und aufgefüllt', 0.15],
  [73, 'kleinigkeit', 'Schlösser und Scharniere geschmiert', 0.15], [74, 'kleinigkeit', 'Service-Anzeige zurückgesetzt', 0.15], [75, 'kleinigkeit', 'Probefahrt', 0.25], [76, 'kleinigkeit', 'Batterie geladen', 0.25],
]
/** Was von den Vorschlägen noch fehlt: weder Nummer noch Name schon vergeben */
export const fehlende = (pakete) => VORLAGE.filter(([nr, , name]) => !pakete.some((p) => p.nr === nr || p.name.trim().toLowerCase() === name.toLowerCase()))
/** Mit der Karte 1–200 stehen die eigenen Zusatzarbeiten dahinter */
const HINTEN = { erschwernis: 201, kleinigkeit: 231, arbeit: 301 }
const klein = (t) => String(t || '').trim().toLowerCase()
export const grosseKarte = (pakete) => (pakete || []).some((p) => p.nr > 100 && p.nr <= 200 && (p.gruppe || 'arbeit') === 'arbeit')
/** Arbeiten nach Kapiteln, sonst eine Liste: [{ titel, liste }] */
export function kapitelListe(pakete, gross = grosseKarte(pakete)) {
  const arbeit = pakete.filter((p) => (p.gruppe || 'arbeit') === 'arbeit')
  const rest = GRUPPEN.slice(1).map(([g, titel]) => ({ titel, liste: pakete.filter((p) => p.gruppe === g) }))
  const l = gross
    ? [...KAPITEL.map(([von, name, was]) => ({ titel: `${von}–${von + 9} ${name}: ${was}`, liste: arbeit.filter((p) => p.nr >= von && p.nr < von + 10) })), { titel: 'Weitere Arbeiten', liste: arbeit.filter((p) => !p.nr || p.nr > 200) }]
    : [{ titel: GRUPPEN[0][1], liste: arbeit }]
  return [...l, ...rest].filter((x) => x.liste.length)
}
/**
 * Karte 1–200 übernehmen, ohne etwas zu verlieren: Gibt es eine Arbeit schon unter demselben Namen, bekommt sie nur die
 * neue Nummer und behält Preis und Inhalt. Andere Arbeiten auf 1–200 rücken nach hinten. Mehrmals ausführbar.
 * → { aendern: [{ id, nr, beschreibung? }], neu: [{ nr, gruppe, name, beschreibung, std }] }
 */
export function karteUebernehmen(pakete) {
  const zusatz = VORLAGE.filter(([, g]) => g !== 'arbeit').map(([nr, g, name, std]) => [nr + 161, name, null, g, std])
  const ziel = [...KARTE.map(([nr, name, was]) => [nr, name, was, 'arbeit', null]), ...zusatz]
  const aendern = [], neu = [], da = new Set(), belegt = new Set(ziel.map(([nr]) => nr))
  for (const [nr, name, beschreibung, gruppe, std] of ziel) {
    const p = pakete.find((x) => !da.has(x.id) && klein(x.name) === klein(name))
    if (!p) { neu.push({ nr, gruppe, name, beschreibung, std }); continue }
    da.add(p.id)
    const w = { ...(p.nr === nr ? {} : { nr }), ...(p.beschreibung || !beschreibung || p.festpreis_netto == null ? {} : { beschreibung }) }
    if (Object.keys(w).length) aendern.push({ id: p.id, ...w })
  }
  const uebrig = pakete.filter((p) => !da.has(p.id) && p.nr)
  uebrig.filter((p) => p.nr > 200 && !belegt.has(p.nr)).forEach((p) => belegt.add(p.nr))
  for (const p of uebrig.filter((x) => x.nr <= 200 || ziel.some(([nr]) => nr === x.nr)).sort((a, b) => a.nr - b.nr)) {
    // Eigene Arbeiten auf einer freien Zeile der Karte (z. B. 9) dürfen dort bleiben, wenn die Karte schon übernommen ist
    if (grosseKarte(pakete) && !belegt.has(p.nr)) { belegt.add(p.nr); continue }
    let n = HINTEN[p.gruppe || 'arbeit']
    while (belegt.has(n)) n++
    belegt.add(n); aendern.push({ id: p.id, nr: n > 999 ? null : n })
  }
  return { aendern, neu }
}
/** Reihenfolge, in der Nummern wandern können, ohne dass zwei dieselbe haben. nr null = Platz machen (nur bei einem Ringtausch) */
export function umzugsfolge(pakete, aendern) {
  const jetzt = new Map(pakete.map((p) => [p.id, p.nr])), offen = [...aendern], folge = []
  while (offen.length) {
    const i = offen.findIndex((x) => x.nr == null || ![...jetzt].some(([id, nr]) => nr === x.nr && id !== x.id))
    if (i < 0) { folge.push({ id: offen[0].id, nr: null }); jetzt.set(offen[0].id, null); continue }
    const [x] = offen.splice(i, 1)
    folge.push(x); if ('nr' in x) jetzt.set(x.id, x.nr)
  }
  return folge
}
export { preisOffen } from './speisekarte.js'
export function freieNummer(pakete, gruppe) {
  const belegt = new Set(pakete.map((p) => p.nr))
  let n = grosseKarte(pakete) && gruppe !== 'arbeit' ? HINTEN[gruppe] : GRUPPEN.find((g) => g[0] === gruppe)?.[2] || 1
  while (belegt.has(n)) n++
  return n > 999 ? null : n
}
