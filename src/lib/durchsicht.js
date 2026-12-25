import { bremseBald, bremseGewechselt, bremseTermin, bremseWechsel } from './bremse.js'
import { round2 } from './steuer.js'
import { zahlLesen, zahlOder } from './zahl.js'
import { isoDatum, zeitText } from './format.js'
import { huVorbei, monatText } from './eingabe.js'
/**
 * Durchsicht am Auto: Prüfpunkte zum Ankreuzen und die Angebote daraus.
 * Nur was jemand am Auto gesehen und angekreuzt hat, gilt als Befund. Nicht Angekreuztes bleibt „nicht geprüft“.
 */
// key: [Name, Piktogramm, Arbeit im Auftrag, Begründung für den Kunden]
const P = {
  scheibe: ['Frontscheibe', 'scheibe', 'Steinschlag in der Frontscheibe instand setzen', 'Ein Steinschlag kann weiterreißen, dann muss die ganze Scheibe neu.'],
  wischer_vorn: ['Wischer vorn', 'wischer', 'Wischerblätter vorn erneuern', 'Schlieren nehmen bei Regen und nachts die Sicht.'],
  licht_vorn: ['Licht vorn', 'licht_vorn', 'Beleuchtung vorn instand setzen', 'Defektes Licht ist ein Mangel bei Kontrolle und HU.'],
  scheinwerfer: ['Scheinwerferglas', 'scheinwerfer', 'Scheinwerfer aufbereiten', 'Matte Gläser leuchten die Straße schlechter aus.'],
  karosserie: ['Lack, Beulen', 'karosserie', 'Lackschaden ausbessern', 'Offene Stellen im Lack rosten weiter.'],
  licht_hinten: ['Licht hinten', 'licht_hinten', 'Beleuchtung hinten instand setzen', 'Ohne Brems- und Rücklicht sehen andere Sie zu spät.'],
  wischer_hinten: ['Wischer hinten', 'wischer_hinten', 'Wischerblatt hinten erneuern', 'Für klare Sicht nach hinten.'],
  reifen_vl: ['Vorn links', 'reifen'], reifen_vr: ['Vorn rechts', 'reifen'], reifen_hl: ['Hinten links', 'reifen'], reifen_hr: ['Hinten rechts', 'reifen'],
  oel: ['Motoröl', 'oel', 'Ölwechsel mit Filter', 'Altes oder zu wenig Öl verschleißt den Motor.'],
  kuehlmittel: ['Kühlmittel', 'kuehlmittel', 'Kühlmittel prüfen und erneuern', 'Es schützt vor Überhitzung und Frost.'],
  bremsfluessigkeit: ['Bremsflüssigkeit', 'bremsfluessigkeit', 'Bremsflüssigkeit wechseln', 'Sie nimmt mit der Zeit Wasser auf, dann lässt die Bremse nach.'],
  wischwasser: ['Wischwasser', 'wischwasser', 'Scheibenreiniger auffüllen', 'Leer heißt: keine Sicht nach dem ersten Lkw.'],
  batterie: ['Batterie', 'batterie', 'Batterie erneuern', 'Schwache Batterien fallen meist beim ersten Frost aus.'],
  riemen: ['Keilriemen', 'riemen', 'Keilrippenriemen erneuern', 'Reißt er, fallen Lichtmaschine und oft auch die Kühlung aus.'],
  luftfilter: ['Luftfilter', 'luftfilter', 'Luftfilter erneuern', 'Ein voller Filter nimmt dem Motor Luft.'],
  innenraumfilter: ['Innenraumfilter', 'innenraumfilter', 'Innenraumfilter erneuern', 'Hält Pollen und Staub draußen, die Scheiben beschlagen weniger.'],
  klima: ['Klimaanlage', 'klima', 'Klimaservice durchführen', 'Kühlt wieder richtig und riecht nicht mehr.'],
  verbandskasten: ['Verbandskasten', 'verbandskasten', 'Verbandskasten erneuern', 'Er hat ein Ablaufdatum und muss im Auto sein.'],
  warndreieck: ['Warndreieck, Weste', 'warndreieck', 'Warndreieck und Warnweste ergänzen', 'Beides ist Pflicht im Auto.'],
  schluessel: ['Schlüsselbatterie', 'schluessel', 'Batterie im Funkschlüssel erneuern', 'Damit der Schlüssel nicht unterwegs ausfällt.'],
  bremse_vorn: ['Bremse vorn', 'bremse', 'Bremsbeläge und Scheiben vorn erneuern', 'Die Bremse ist verschlissen, der Bremsweg wird länger.'],
  bremse_hinten: ['Bremse hinten', 'bremse', 'Bremsbeläge und Scheiben hinten erneuern', 'Die Bremse ist verschlissen, der Bremsweg wird länger.'],
  stossdaempfer: ['Stoßdämpfer', 'stossdaempfer', 'Stoßdämpfer erneuern', 'Schwache Dämpfer verlängern den Bremsweg und fressen Reifen.'],
  lenkung: ['Lenkung, Achse', 'lenkung', 'Achsvermessung und Lenkung instand setzen', 'Spiel oder falsche Spur fahren Reifen einseitig ab.'],
  manschette: ['Achsmanschette', 'manschette', 'Achsmanschette erneuern', 'Dringt Schmutz ein, geht das ganze Gelenk kaputt.'],
  auspuff: ['Auspuff', 'auspuff', 'Auspuff instand setzen', 'Undicht oder lose fällt er bei der HU durch.'],
  oelverlust: ['Dichtheit', 'oelverlust', 'Undichtigkeit suchen und beheben', 'Fehlendes Öl schadet dem Motor und der Umwelt.'],
  unterboden: ['Unterboden, Rost', 'unterboden', 'Unterboden entrosten und versiegeln', 'Früh behandelt bleibt es ein kleiner Schaden.'],
}
export const PUNKTE = Object.fromEntries(Object.entries(P).map(([k, [name, icon, arbeit, warum]]) => [k, { name: k.startsWith('reifen_') ? `Reifen ${name.toLowerCase()}` : name, kurz: name, icon, arbeit, warum, reifen: k.startsWith('reifen_') }]))

export const BEREICHE = [
  { key: 'vorn', titel: 'Vorn', punkte: ['scheibe', 'wischer_vorn', 'licht_vorn', 'scheinwerfer'] },
  { key: 'reifen', titel: 'Reifen', punkte: ['reifen_vl', 'reifen_vr', 'reifen_hl', 'reifen_hr'] },
  { key: 'hinten', titel: 'Hinten und rundum', punkte: ['licht_hinten', 'wischer_hinten', 'karosserie'] },
  { key: 'haube', titel: 'Unter der Haube', punkte: ['oel', 'kuehlmittel', 'bremsfluessigkeit', 'wischwasser', 'batterie', 'riemen', 'luftfilter'] },
  { key: 'innen', titel: 'Innen und Kofferraum', punkte: ['innenraumfilter', 'klima', 'verbandskasten', 'warndreieck', 'schluessel'] },
  { key: 'unten', titel: 'Auf der Bühne', buehne: true, punkte: ['bremse_vorn', 'bremse_hinten', 'stossdaempfer', 'lenkung', 'manschette', 'auspuff', 'oelverlust', 'unterboden'] },
]

const REIFEN = ['reifen_vl', 'reifen_vr', 'reifen_hl', 'reifen_hr'], LICHT = ['licht_vorn', 'licht_hinten'], BREMSE = ['bremse_vorn', 'bremse_hinten']
const FAHRWERK = [...BREMSE, 'stossdaempfer', 'lenkung', 'manschette', 'auspuff', 'oelverlust', 'unterboden']
/** Fertige Prüflisten: eine Auswahl aus den Punkten. monate = dann steht der Check vorn */
export const CHECKS = [
  { key: 'winter', name: 'Winter-Check', monate: [10, 11, 12, 1, 2], punkte: [...REIFEN, ...LICHT, 'scheibe', 'wischer_vorn', 'wischer_hinten', 'scheinwerfer', 'kuehlmittel', 'wischwasser', 'batterie', 'oel', ...BREMSE] },
  { key: 'fruehjahr', name: 'Frühjahrs-Check', monate: [3, 4, 5], punkte: [...REIFEN, 'scheibe', 'wischer_vorn', 'wischer_hinten', 'karosserie', 'unterboden', 'klima', 'innenraumfilter', 'oel', 'kuehlmittel', 'wischwasser', ...BREMSE] },
  { key: 'urlaub', name: 'Urlaubs-Check', monate: [6, 7, 8, 9], punkte: [...REIFEN, ...LICHT, 'scheibe', 'wischer_vorn', 'oel', 'kuehlmittel', 'bremsfluessigkeit', 'wischwasser', 'batterie', 'riemen', 'klima', 'verbandskasten', 'warndreieck', ...BREMSE] },
  { key: 'hu', name: 'HU-Vorprüfung', punkte: ['scheibe', 'wischer_vorn', ...LICHT, 'scheinwerfer', ...REIFEN, 'karosserie', 'bremsfluessigkeit', 'verbandskasten', 'warndreieck', ...FAHRWERK] },
  { key: 'gebraucht', name: 'Gebrauchtwagen-Check', punkte: BEREICHE.flatMap((b) => b.punkte) },
]
/** Was zur Jahreszeit passt, steht vorn */
export const checksSortiert = (monat = new Date().getMonth() + 1) => [...CHECKS].sort((a, b) => !!b.monate?.includes(monat) - !!a.monate?.includes(monat))
/** Bereiche mit nur den Punkten dieses Checks; ohne Check alle */
export const bereicheFuer = (key) => { const c = CHECKS.find((x) => x.key === key); return c ? BEREICHE.map((b) => ({ ...b, punkte: b.punkte.filter((k) => c.punkte.includes(k)) })).filter((b) => b.punkte.length) : BEREICHE }
/** Vollständig ist ein Check erst, wenn jeder einzelne Punkt angekreuzt ist */
export const fertigeChecks = (punkte = {}) => CHECKS.filter((c) => c.punkte.every((k) => STUFEN[punkte[k]?.s]))

/** Ohne Befund, einfach mit ankreuzen */
export const EXTRAS = {
  raeder: { name: 'Räder wechseln', icon: 'raeder', arbeit: 'Räder wechseln', warum: 'Das Auto ist schon da, ein Termin weniger.' },
  hu: { name: 'HU mitmachen', icon: 'hu', arbeit: 'Hauptuntersuchung vorbereiten und vorführen', warum: 'Alles in einem Termin erledigt.' },
  saisoncheck: { name: 'Urlaubs-Check', icon: 'saisoncheck', arbeit: 'Urlaubs- und Wintercheck', warum: 'Vor der langen Fahrt einmal alles geprüft.' },
  waesche: { name: 'Wäsche', icon: 'waesche', arbeit: 'Außenwäsche', warum: 'Sie holen ein sauberes Auto ab.' },
  innenreinigung: { name: 'Innenreinigung', icon: 'innenreinigung', arbeit: 'Innenreinigung', warum: 'Gesaugt und ausgewischt zurück.' },
  versiegelung: { name: 'Scheibe versiegeln', icon: 'versiegelung', arbeit: 'Frontscheibe versiegeln', warum: 'Regen perlt ab.' },
  oel_liter: { name: 'Öl für unterwegs', icon: 'oel_liter', arbeit: 'Motoröl 1 Liter zum Nachfüllen', warum: 'Passend zum Motor, für den Kofferraum.' },
}
const ACHSEN = { reifen_vorn: ['vorn', ['reifen_vl', 'reifen_vr']], reifen_hinten: ['hinten', ['reifen_hl', 'reifen_hr']] }
/** Alles, wofür es einen Standardpreis geben kann */
export const ANGEBOTE = {
  ...Object.fromEntries(Object.entries(PUNKTE).filter(([, p]) => !p.reifen)),
  ...Object.fromEntries(Object.entries(ACHSEN).map(([k, [wo]]) => [k, { name: `Reifen ${wo}`, icon: 'reifen', arbeit: `2 Reifen ${wo} erneuern, montieren und wuchten`, warum: 'Mit wenig Profil rutscht das Auto bei Nässe früher.' }])),
  ...EXTRAS,
}

export const PROFIL_ROT = 2.5
export const STUFEN = { ok: 'in Ordnung', bald: 'bald', jetzt: 'jetzt' }
export const zahl = (v) => zahlOder(v)

/** Profiltiefe → Stufe. Unter 1,6 mm ist verboten, unter 2,5 mm gilt bei uns als jetzt nötig (rot); empfohlen sind im Sommer 3 mm, im Winter 4 mm. */
export function profilStufe(mm, monat = new Date().getMonth() + 1) {
  const n = zahl(mm)
  if (n == null || n < 0 || n > 20) return null
  return n < PROFIL_ROT ? 'jetzt' : n < (monat >= 10 || monat <= 3 ? 4 : 3) ? 'bald' : 'ok'
}

const SCHWERE = { ok: 0, bald: 1, jetzt: 2 }
/** Angebote aus Befunden und angekreuzten Extras, Dringendes zuerst. Reifen immer achsweise. */
export function angebotsliste(punkte = {}, extras = []) {
  const liste = []
  const mitNotiz = (p) => (p?.notiz?.trim() ? ` ${p.notiz.trim()}` : '')
  for (const b of BEREICHE) {
    if (b.key === 'reifen') {
      for (const [key, [, raeder]] of Object.entries(ACHSEN)) {
        const betroffen = raeder.filter((r) => SCHWERE[punkte[r]?.s] > 0)
        if (!betroffen.length) continue
        const stufe = betroffen.some((r) => punkte[r].s === 'jetzt') ? 'jetzt' : 'bald'
        const mm = betroffen.map((r) => zahl(punkte[r].mm)).filter((x) => x != null)
        liste.push({ key, stufe, ...ANGEBOTE[key], befund: (mm.length ? `Profil ${String(Math.min(...mm)).replace('.', ',')} mm.` : '') + betroffen.map((r) => mitNotiz(punkte[r])).join(''), foto: betroffen.map((r) => punkte[r].foto).find(Boolean) })
      }
      continue
    }
    for (const key of b.punkte) if (SCHWERE[punkte[key]?.s] > 0) liste.push({ key, stufe: punkte[key].s, ...ANGEBOTE[key], befund: mitNotiz(punkte[key]).trim(), foto: punkte[key].foto })
  }
  for (const key of extras) if (ANGEBOTE[key] && !liste.some((a) => a.key === key)) liste.push({ key, stufe: 'extra', ...ANGEBOTE[key], befund: '' })
  const rang = { jetzt: 0, bald: 1, extra: 2 }
  return liste.sort((a, b) => rang[a.stufe] - rang[b.stufe])
}

const JAHR = 365.25 * 86400000
/**
 * Gründe aus den eigenen Daten, warum etwas passen könnte. Behauptet nur, was dort steht.
 * auftraege: [{ annahme_am, status, auftragsposition: [{ bezeichnung }] }], letzte: frühere Durchsicht { erstellt_am, angebote }
 */
export function anlaesse({ fz, reifen = [], auftraege = [], letzte = null, wartung = [], jetzt = new Date() }) {
  const liste = []
  const dazu = (key, grund) => { if (ANGEBOTE[key] && !liste.some((x) => x.key === key)) liste.push({ key, grund }) }
  const tag = (d) => zeitText(d, { day: '2-digit', month: '2-digit', year: 'numeric' })
  const gemacht = (muster, seit) => auftraege.some((a) => a.status !== 'storniert' && new Date(a.annahme_am) >= seit && (a.auftragsposition || []).some((p) => muster(p.bezeichnung || '')))
  if (fz?.naechste_hu && new Date(fz.naechste_hu) - jetzt < 60 * 86400000) dazu('hu', huVorbei(fz.naechste_hu, isoDatum(jetzt)) ? `HU war ${monatText(fz.naechste_hu)} fällig` : `HU fällig ${monatText(fz.naechste_hu)}`)
  for (const a of letzte?.angebote || []) {
    if (a.antwort === 'ja' || !ANGEBOTE[a.punkt] || a.stufe === 'extra' || gemacht((t) => t.startsWith(a.text), new Date(letzte.erstellt_am))) continue
    dazu(a.punkt, `Am ${tag(letzte.erstellt_am)} empfohlen, bei uns noch nicht gemacht`)
  }
  const bremse = bremseTermin(wartung, bremseWechsel(auftraege))
  if (bremseBald(bremse, isoDatum(jetzt))) dazu('bremsfluessigkeit', `Bremsflüssigkeit fällig ${bremse.slice(5, 7)}/${bremse.slice(0, 4)}`)
  const m = jetzt.getMonth() + 1
  const saison = m >= 9 && m <= 12 ? 'winter' : m >= 3 && m <= 5 ? 'sommer' : null
  if (saison && reifen.some((r) => r.saison === saison)) dazu('raeder', `${saison === 'winter' ? 'Winter' : 'Sommer'}räder liegen bei uns`)
  if (fz?.erstzulassung && jetzt - new Date(fz.erstzulassung) > 3 * JAHR) {
    const seit = new Date(jetzt - 2 * JAHR)
    if (!gemacht((t) => /klima/i.test(t), seit)) dazu('klima', 'In den letzten 2 Jahren nicht bei uns gemacht')
    if (!bremse && !gemacht(bremseGewechselt, seit)) dazu('bremsfluessigkeit', 'In den letzten 2 Jahren nicht bei uns gewechselt')
  }
  return liste
}

/** Preis inkl. MwSt. ↔ netto (die Datenbank rechnet netto) */
export const nettoAus = (brutto, satz) => { const b = zahl(brutto); return b == null ? null : round2(b / (1 + satz / 100)) }
export const bruttoAus = (netto, satz) => round2((Number(netto) * (100 + Number(satz))) / 100)

/** Für die Datenbank: nur beantwortete Angebote brauchen einen Preis, „Ja“ zwingend */
export function angeboteFertig(liste, antworten, satz) {
  return liste.map((a) => {
    const w = antworten[a.key] || {}
    zahlLesen(w.brutto)   // Unlesbares melden, nicht als „ohne Preis“ speichern
    const netto = nettoAus(w.brutto, satz)
    const text = (w.text ?? a.arbeit).trim() || a.arbeit
    if (netto != null && netto <= 0) throw new Error(`Der Preis für „${text}“ muss über 0 € liegen.`)
    if (w.antwort === 'ja' && netto == null) throw new Error(`Für „${text}“ fehlt der Preis.`)
    return { id: w.id || crypto.randomUUID(), punkt: a.key, stufe: a.stufe, text, netto, antwort: w.antwort || 'offen', foto_id: a.foto || null }
  })
}

/** Nur was sich geändert hat; null = Kreuz entfernt. So überschreiben sich zwei Handys nicht. */
export function geaendertePunkte(vorher = {}, nachher = {}) {
  const neu = Object.entries(nachher).filter(([k, p]) => JSON.stringify(p) !== JSON.stringify(vorher[k]))
  return Object.fromEntries([...neu, ...Object.keys(vorher).filter((k) => !(k in nachher)).map((k) => [k, null])])
}

/** Text für Protokoll und Übersicht */
export function befundText(key, p) {
  const mm = PUNKTE[key]?.reifen && zahl(p.mm) != null ? ` ${String(zahl(p.mm)).replace('.', ',')} mm` : ''
  return `${PUNKTE[key]?.name || key}${mm}${p.notiz?.trim() ? `: ${p.notiz.trim()}` : ''}`
}
export const nachStufe = (punkte = {}, s) => Object.keys(PUNKTE).filter((k) => punkte[k]?.s === s)
