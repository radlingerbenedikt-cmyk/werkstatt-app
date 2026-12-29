// Datenschutz: Texte, Fristen und Aufbereitung (reine Logik, testbar).
// Die Texte sind Vorlagen und ersetzen keine Prüfung durch den Betrieb.
import { datum, datumZeit, eur } from './format.js'

export const VORGANG = {
  auskunft: 'Auskunft', loeschung: 'Löschung', berichtigung: 'Berichtigung', widerspruch: 'Widerspruch',
  einschraenkung: 'Einschränkung', panne: 'Datenpanne', aufraeumen: 'Aufgeräumt',
}
/** Diesen Satz kreuzt der Kunde im Portal an; er wird als Nachweis mitgespeichert. Vor dem Einsatz bitte rechtlich prüfen lassen */
export const EINWILLIGUNG_TEXT = {
  werbung_email: (w) => `Ja, ${kurzName(w)} darf mir Angebote und Aktionen per E-Mail schicken.`,
  werbung_telefon: (w) => `Ja, ${kurzName(w)} darf mir Angebote und Aktionen per Telefon, WhatsApp oder SMS mitteilen.`,
}
const kurzName = (w) => String(w || 'die Werkstatt').slice(0, 100)
export const ZWECK = { werbung_email: 'Werbung per E-Mail', werbung_telefon: 'Werbung per Telefon, WhatsApp, SMS' }

export const FRIST_TEXT = {
  terminanfragen: ['Online-Terminanfragen', 'nach dem Termin'],
  meldungen: ['Hinweise in der App', 'nach dem Hinweis'],
  fahrerdaten: ['Geburtsdatum und Führerscheinnummer im Leihvertrag', 'nach der Rückgabe'],
  chat: ['Chat mit Kunden', 'nach der Nachricht'],
  nachrichten: ['Verschickte Erinnerungen', 'nach dem Versand'],
  auftragsbeweise: ['Fotos und Unterschriften am Auftrag', 'nach Ende des Jahres der Fertigstellung'],
  dokumente: ['Unfalldaten und unterschriebene Dokumente', 'nach Ende des Jahres'],
  schriftverkehr: ['E-Mail-Verlauf, Leihwagen-Verträge und Widerrufe', 'nach Ende des Jahres'],
  posteingang: ['E-Mail-Anhänge im Posteingang', 'nach dem Empfang, wenn du sie ignoriert hast. Übernommene Belege bleiben 8 Jahre ab Jahresende'],
  arbeitszeiten: ['Arbeitszeiten und Abwesenheiten', 'nach Ende des Monats. Der Stand der Stundenkonten bleibt. Vorher mit dem Lohnbüro klären, ob dort alles vorliegt'],
  datenschutz: ['Erledigte Datenschutz-Vorgänge', 'nach dem Abschluss'],
  kunden: ['Kunden ohne neuen Kontakt anonymisieren', 'nach Ende des Jahres mit dem letzten Kontakt'],
}
export const monateText = (m) => m == null ? 'keine Frist' : m % 12 === 0 ? (m === 12 ? '1 Jahr' : `${m / 12} Jahre`) : m === 1 ? '1 Monat' : `${m} Monate`

/** Restzeit bis zur Frist: { text, ton: 'rot' | 'gelb' | 'grau' } */
export function restzeit(frist, jetzt = new Date()) {
  if (!frist) return { text: '–', ton: 'grau' }
  const std = (new Date(frist) - jetzt) / 3600e3
  if (std < 0) return { text: 'Frist abgelaufen', ton: 'rot' }
  if (std < 72) return { text: `noch ${Math.floor(std)} Std.`, ton: 'rot' }
  const tage = Math.floor(std / 24)
  return { text: `noch ${tage} Tage`, ton: tage <= 10 ? 'gelb' : 'grau' }
}

const anschrift = (f) => [f?.strasse, [f?.plz, f?.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ')

/** Datenschutzhinweis nach Art. 13 DSGVO für Terminbuchung, Portal und Freigabe: [[Überschrift, Text], …] */
export function hinweisAbschnitte(f = {}) {
  const fr = f.fristen || {}
  return [
    ['Wer ist verantwortlich?', [f.name, f.inhaber, anschrift(f), f.telefon && `Telefon: ${f.telefon}`, f.email && `E-Mail: ${f.email}`, f.kontakt && `Kontakt für Datenschutz: ${f.kontakt}`].filter(Boolean).join('\n')],
    ['Wofür verarbeiten wir Ihre Daten?', 'Für Ihre Terminanfrage, den Werkstattauftrag, Kostenfreigaben, Rechnungen und Ihre Nachrichten an uns (Art. 6 Abs. 1 Buchstabe b DSGVO). Rechnungen und Buchungsunterlagen bewahren wir auf, weil das Gesetz es verlangt (Buchstabe c). Fotos und Unterschriften bei der Annahme sowie Erinnerungen, zum Beispiel an die Hauptuntersuchung, beruhen auf unserem berechtigten Interesse an sicherem Nachweis und gutem Service (Buchstabe f). Werbung erhalten Sie nur, wenn Sie eingewilligt haben oder das Gesetz es erlaubt.'],
    ['Welche Daten sind das?', 'Name, Kontaktdaten, Kennzeichen, Fahrzeugdaten mit Fahrgestellnummer, Auftrags- und Rechnungsdaten, Ihre Nachrichten und, falls nötig, Fotos des Fahrzeugs und Unterschriften. Bei Leihwagen kommen Führerscheindaten dazu. Ohne Name und eine Kontaktmöglichkeit können wir Termine nicht bestätigen.'],
    ['Wer bekommt die Daten?', 'Dienstleister, die unsere Werkstatt-Software, die Datenbank, die Webseite und den E-Mail-Versand betreiben, arbeiten nach unseren Weisungen. Soweit im Einzelfall nötig, geben wir Daten an die Prüforganisation (HU/AU), unser Steuerbüro und die Bank weiter, bei Unfallschäden mit Ihrer Zustimmung auch an die Versicherung. Setzen wir zum Auslesen einen KI-Dienst ein, erhält er Fotos von Kennzeichen und Tacho sowie Belege und diktierte Arbeiten. Fotos vom Fahrzeugschein erhält er nicht, die lesen wir auf unserem eigenen Gerät aus. Wir prüfen die ausgelesenen Angaben, der Dienst trifft keine Entscheidungen über Sie. Gibt ein Dienstleister Daten in ein Land außerhalb der EU weiter, geschieht das nur mit den Garantien der Art. 44 ff. DSGVO.'],
    ['Wie lange speichern wir?', [`Terminanfragen: ${monateText(fr.terminanfragen ?? 6)}.`, `Chat und Nachrichten: ${monateText(fr.chat ?? 36)}.`, `Fotos und Unterschriften: ${monateText(fr.auftragsbeweise ?? 36)} ab Jahresende.`, 'Rechnungen: 8 Jahre ab Jahresende (gesetzliche Pflicht).', 'Übrige Kundendaten löschen oder anonymisieren wir, wenn sie nicht mehr gebraucht werden.'].join('\n')],
    ['Ihre Rechte', 'Sie können Auskunft, Berichtigung, Löschung, Einschränkung und die Übertragung Ihrer Daten verlangen. Einwilligungen können Sie jederzeit für die Zukunft widerrufen. Erinnerungen, Werbung und Verarbeitungen aus berechtigtem Interesse können Sie widersprechen. Eine kurze Nachricht an uns genügt.'],
    ['Beschwerde', `Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren${f.aufsicht ? `, für uns zuständig: ${f.aufsicht}` : ', zum Beispiel in Ihrem Bundesland'}.`],
    ['Cookies und Tracking', 'Diese Seite verwendet keine Werbe- oder Analyse-Cookies. Im Kundenportal merkt sich Ihr Browser nach der Bestätigung einen Zugangsschlüssel, damit Sie die Angaben nicht jedes Mal eintippen müssen: bis Sie den Browser schließen, auf Wunsch 30 Tage. „Abmelden“ löscht ihn sofort.'],
  ]
}

/** Verzeichnis der Verarbeitungstätigkeiten (Art. 30 DSGVO) – Vorlage passend zu den Funktionen der App */
export const VERZEICHNIS = [
  ['Aufträge und Kundenverwaltung', 'Annahme, Reparatur, Abrechnung', 'Kunden, Fahrzeughalter', 'Kontakt-, Fahrzeug- und Auftragsdaten, Fotos, Unterschriften', 'Art. 6 Abs. 1 b, f', 'Betreiber der Datenbank; KI-Dienst für Fotos von Kennzeichen und Tacho sowie Diktate (nur wenn eingerichtet); Anbieter des Browsers bei Spracheingabe', 'siehe Löschfristen'],
  ['Rechnungen und Buchführung', 'Rechnung, Zahlung, Mahnung, DATEV', 'Kunden, Lieferanten', 'Rechnungs- und Zahlungsdaten', 'Art. 6 Abs. 1 b, c; § 147 AO, § 14b UStG', 'Steuerbüro, Bank, Finanzamt', 'Belege 8 Jahre, Bücher und Abschlüsse 10 Jahre'],
  ['Online-Termin und Kundenportal', 'Terminbuchung, Freigabe, Nachrichten', 'Kunden, Interessenten', 'Name, Kontakt, Kennzeichen, Nachrichten', 'Art. 6 Abs. 1 b', 'Betreiber von Datenbank und Webseite', 'siehe Löschfristen'],
  ['Erinnerungen und Werbung', 'HU, Service, Aktionen', 'Kunden', 'Name, E-Mail, Telefon, Einwilligung', 'Art. 6 Abs. 1 a, f; § 7 UWG', 'E-Mail-Dienst', 'bis Widerspruch, siehe Löschfristen'],
  ['Unfallschäden', 'Abwicklung mit Versicherung', 'Kunden, Unfallgegner', 'Unfalldaten, Kennzeichen, Schadennummer', 'Art. 6 Abs. 1 a, b, f', 'Versicherung, Gutachter, Anwalt', 'siehe Löschfristen'],
  ['Leihwagen', 'Verleih, Vermietung, Haftung', 'Fahrer', 'Name, Geburtsdatum, Führerscheinnummer', 'Art. 6 Abs. 1 b, f', 'Versicherung, Behörden im Einzelfall', 'siehe Löschfristen'],
  ['Lieferscheine, Posteingang, HU-Sammelrechnungen', 'Belege lesen und zuordnen', 'Lieferanten, Kunden', 'Belege, Kennzeichen, Fahrgestellnummer', 'Art. 6 Abs. 1 c, f', 'E-Mail-Dienst, KI-Dienst (nur wenn eingerichtet)', '8 Jahre für Buchungsbelege'],
  ['Mitarbeiter-Zugänge und Zeiten', 'Anmeldung, Schutz vor fremdem Zugriff, Arbeitszeit, Protokoll', 'Mitarbeiter', 'E-Mail, Anmeldezeiten, Art des Geräts, Zeiten je Auftrag', 'Art. 6 Abs. 1 b, c, f; § 26 BDSG', 'Betreiber der Datenbank', 'bis Ende der Beschäftigung und Ablauf gesetzlicher Fristen; Sicherheitsprotokoll 12 Monate'],
  ['Arbeitszeit, Abwesenheit, Unterweisungen und Nachweise', 'Stundenkonto, Arbeitsschutz, Nachweis der Befähigung (z. B. Hochvolt)', 'Mitarbeiter', 'Kommen und Gehen, Pausen, abwesend von/bis ohne Grund, Unterschrift, Nachweise mit Nummer, ausgegebene Schlüssel und Geräte', 'Art. 6 Abs. 1 b, c; § 26 BDSG, § 16 ArbZG, § 12 ArbSchG', 'Lohnbüro, Berufsgenossenschaft im Einzelfall', 'Arbeitszeiten siehe Löschfristen (mindestens 2 Jahre); Unterweisungen und Nachweise bis Ende der Beschäftigung und Ablauf möglicher Ansprüche'],
  ['Kopien der Rechnungen außerhalb der App', 'Zweite Ablage als PDF und E-Rechnung im gewählten Ordner, z. B. Google Drive', 'Kunden', 'Rechnungen mit Name, Anschrift, Fahrzeug und Leistung', 'Art. 6 Abs. 1 c, f; § 147 AO', 'Anbieter des Online-Speichers, z. B. Google (nur wenn eingerichtet)', '8 Jahre ab Jahresende, danach im Ordner von Hand löschen'],
  ['Kalender-Abgleich', 'Termine aus einem Google-Kalender anzeigen', 'Kunden, Mitarbeiter', 'Titel und Zeit der Termine', 'Art. 6 Abs. 1 b, f', 'Google als Anbieter des Kalenders (nur wenn eingerichtet)', 'solange der Termin im Kalender steht'],
].map(([name, zweck, personen, daten, grundlage, empfaenger, dauer]) => ({ name, zweck, personen, daten, grundlage, empfaenger, dauer }))

/** Schutzmaßnahmen (Art. 32 DSGVO), die in der App umgesetzt sind */
export const MASSNAHMEN = [
  'Zugang nur für freigeschaltete Konten, geprüft bei jeder Anfrage in der Datenbank',
  'Zwei-Faktor-Anmeldung, für alle als Pflicht einstellbar',
  'Rechte je Mitarbeiter einzeln vergeben, in der Datenbank durchgesetzt',
  'Kundenportal nur mit persönlichem Link und zweitem Nachweis (Name mit Anschrift oder Fahrgestellnummer), Sperre nach falschen Eingaben',
  'Rollen Chef und Mitarbeiter; Protokoll, Sicherung, Auskunft und Löschung nur für Chefs',
  'Abmeldung nach Leerlauf, Fernabmeldung verlorener Geräte',
  'Verschlüsselte Übertragung (HTTPS)',
  'Datensicherung jede Nacht, auf Wunsch zusätzlich verschlüsselt bei einem zweiten Anbieter. Gelöschte Daten verschwinden dort nach 180 Tagen (Einrichtung laut Anleitung)',
  'Änderungsprotokoll und unveränderbare Rechnungen mit Hash-Kette',
  'Schutz vor Massenlöschung, begrenzte öffentliche Formulare, private Dateiablage',
  'Löschfristen und Anonymisierung mit Nachweis',
]

/** Was die Function lieferschein-lesen an den KI-Dienst schickt, je modus. Neue Funktionen hier eintragen (geprüft im Test). */
export const KI_DATEN = {
  lieferschein: 'Lieferscheine und Warenkörbe', beleg: 'Rechnungen von Lieferanten aus dem Postfach', hu: 'HU-Sammelrechnungen mit Kennzeichen',
  kennzeichen: 'Fotos vom Kennzeichen', tacho: 'Fotos vom Tacho', positionen: 'diktierte Arbeiten als Text',
}
const KI_TEXT = `liest aus: ${Object.values(KI_DATEN).join('; ')}. Nur wenn eingerichtet. Vorher Vertrag zur Auftragsverarbeitung und Übermittlung in die USA prüfen`

export const DIENSTLEISTER = [
  ['Supabase', 'Datenbank, Anmeldung, Dateien', true], ['Netlify oder anderer Webspace', 'liefert die App aus', true],
  ['E-Mail-Anbieter, z. B. Google', 'Versand und Lieferschein-Postfach', true], ['Anthropic (KI-Dienst, USA)', KI_TEXT, false],
  ['Anbieter des Browsers, z. B. Google oder Apple', 'wandelt beim Diktieren Sprache in Text um. Nur bei Spracheingabe, keine Kundennamen diktieren', false],
  ['Online-Speicher für Rechnungskopien und Kalender, z. B. Google', 'nur wenn eingerichtet. Dafür ein Geschäftskonto (Google Workspace) mit Vertrag nutzen und den Ordner mit niemandem teilen', false],
  ['Speicher außer Haus, z. B. Backblaze oder Hetzner', 'verschlüsselte Kopie der Nachtsicherung, nur wenn eingerichtet', false],
]

const NAMEN = { fahrzeuge: 'Fahrzeuge', fahrzeugscheine: 'Angaben aus dem Fahrzeugschein', technik: 'Technische Angaben zum Fahrzeug', auftraege: 'Aufträge', durchsichten: 'Durchsichten bei der Annahme', angebote: 'Angebote', freigaben: 'Kostenfreigaben',
  rechnungen: 'Rechnungen', zahlungen: 'Zahlungen', bankumsaetze: 'Zahlungseingänge laut Bank', mahnungen: 'Mahnungen', versand: 'Verschickte E-Mails', erinnerungen: 'Erinnerungen und Nachrichten', chat: 'Chat', interne_nachrichten: 'Interne Nachrichten zum Auftrag',
  bestellungen: 'Teilebestellungen', terminanfragen: 'Terminanfragen', reifen: 'Eingelagerte Reifen', leihvertraege: 'Leihwagen', unfaelle: 'Unfälle', dokumente: 'Dokumente', hu_pruefungen: 'HU-Prüfungen', tickets: 'Tickets', bonus: 'Bonuspunkte',
  einwilligungen: 'Einwilligungen', widerrufe: 'Widerrufe von Verträgen', datenschutz: 'Datenschutz-Anfragen', portal: 'Kundenportal' }
const FELD = { anzeigename: 'Name', kundennr: 'Kundennummer', auftragsnr: 'Auftrag', rechnungsnr: 'Rechnung', annahme_am: 'Annahme', erstellt_am: 'erstellt', eingelagert_am: 'eingelagert', ausgelagert_am: 'ausgelagert', kundenwunsch: 'Kundenwunsch', interne_notiz: 'Notiz', strasse: 'Straße', plz: 'PLZ', email: 'E-Mail',
  fin: 'Fahrgestellnummer', km_stand: 'km-Stand', naechste_hu: 'nächste HU', erinnerung_ok: 'Erinnerungen erlaubt', brutto: 'Betrag', eingang_am: 'Eingang', erteilt_am: 'erteilt', widerrufen_am: 'widerrufen', fahrer_geburtsdatum: 'Geburtsdatum', fuehrerschein_nr: 'Führerschein', gesendet_am: 'gesendet', empfaenger: 'Empfänger', unterschrieben_am: 'unterschrieben', uebergeben_an: 'übergeben an', foto_notizen: 'Notizen zu Fotos', gueltig_bis: 'gültig bis', link_gueltig_bis: 'Link gültig bis', angemeldete_geraete: 'angemeldete Geräte', iban: 'IBAN', einzelpreis_netto: 'Einzelpreis netto' }
const lesbar = (k, v) => {
  if (v === true) return 'ja'
  if (v === false) return 'nein'
  if (k === 'brutto' || k === 'betrag' || k === 'offen') return eur(v)
  if (typeof v === 'string' && v.startsWith('data:')) return 'als Bild gespeichert'
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v)) return datum(v)
  if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) return datumZeit(v)
  return String(v)
}
const feldName = (k) => FELD[k] || k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ')
const leer = (v) => v === null || v === undefined || v === ''
/** Verschachteltes (Anschrift auf der Rechnung, Fahrzeugschein, Prüfpunkte) ausschreiben. Nichts Gespeichertes darf still fehlen */
const tief = (k, v) => leer(v) ? '' : Array.isArray(v) ? v.map((x) => tief(k, x)).filter(Boolean).join('; ')
  : typeof v === 'object' ? Object.entries(v).map(([n, x]) => [feldName(n), tief(n, x)]).filter(([, x]) => x).map(([n, x]) => `${n}: ${x}`).join(', ') : lesbar(k, v)
const zeile = (o) => Object.entries(o).filter(([k]) => k !== 'positionen').map(([k, v]) => [feldName(k), tief(k, v)]).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(' · ')
const position = (p) => { const { bezeichnung, menge, einzelpreis_netto: preis, einheit, pos: _, ...rest } = p, mehr = zeile(rest); return `   – ${menge ?? 1} ${einheit && einheit !== 'Stk' ? einheit : '×'} ${bezeichnung}${leer(preis) ? '' : `, ${eur(preis)} netto`}${mehr ? ` (${mehr})` : ''}` }

/** Auskunft (JSON aus kunde_auskunft) als lesbare Abschnitte: [[Überschrift, [Zeilen]], …]; leere fehlen */
export function auskunftAbschnitte(j) {
  const l = [['Stammdaten', [zeile(j.stammdaten || {})]]]
  // Bereiche, die hier noch keinen Namen haben, kommen am Ende trotzdem mit
  const alle = [...Object.entries(NAMEN), ...Object.keys(j).filter((k) => !NAMEN[k] && Array.isArray(j[k])).map((k) => [k, feldName(k)])]
  for (const [k, name] of alle) {
    const liste = j[k] || []
    if (liste.length) l.push([`${name} (${liste.length})`, liste.map((x) => [zeile(x), ...(x.positionen || []).map(position)].join('\n'))])
  }
  return l
}
