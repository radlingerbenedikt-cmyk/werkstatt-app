// Datenschutz: Texte, Fristen und Aufbereitung (reine Logik, testbar).
// Die Texte sind Vorlagen und ersetzen keine Prüfung durch den Betrieb.
import { datum, datumZeit, eur } from './format.js'

export const VORGANG = {
  auskunft: 'Auskunft', loeschung: 'Löschung', berichtigung: 'Berichtigung', widerspruch: 'Widerspruch',
  einschraenkung: 'Einschränkung', panne: 'Datenpanne', aufraeumen: 'Aufgeräumt',
}
/** Diesen Satz kreuzt der Kunde im Portal an; er wird als Nachweis mitgespeichert. Vor dem Einsatz bitte rechtlich prüfen lassen */
export const EINWILLIGUNG_TEXT = {
  werbung_email: (w) => `Ja, ${kurzName(w)} darf mich per E-Mail an HU, Reifen und Service erinnern, mir Angebote schicken und mich um eine Bewertung bitten. Jederzeit widerrufbar.`,
  werbung_telefon: (w) => `Ja, ${kurzName(w)} darf mich per Telefon, WhatsApp oder SMS an HU, Reifen und Service erinnern, mir Angebote machen und mich um eine Bewertung bitten. Jederzeit widerrufbar.`,
}
const kurzName = (w) => String(w || 'die Werkstatt').slice(0, 80)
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

/** Speicherdauer für die Hinweise. Steht die Frist auf „nie“, darf dort nicht der Vorschlag stehen */
const dauer = (fr, art, sonst) => { const m = art in fr ? fr[art] : sonst; return m == null ? 'bis die Daten nicht mehr gebraucht werden' : monateText(m) }
const ab = (fr, art, sonst, wann) => { const d = dauer(fr, art, sonst); return d.startsWith('bis') ? d : `${d} ${wann}` }
const DRITTLAND = 'Einzelne Dienstleister sitzen in den USA oder setzen dort weitere Dienste ein. Dann stützen wir uns auf einen Angemessenheitsbeschluss der EU-Kommission (Art. 45 DSGVO) oder auf EU-Standardvertragsklauseln (Art. 46 DSGVO).'
const wer = (f) => [f.name, f.inhaber, anschrift(f), f.telefon && `Telefon: ${f.telefon}`, f.email && `E-Mail: ${f.email}`, f.kontakt && `Kontakt für Datenschutz: ${f.kontakt}`].filter(Boolean).join('\n')
const beschwerde = (f) => `Sie können sich bei einer Datenschutz-Aufsichtsbehörde beschweren${f.aufsicht ? `, für uns zuständig: ${f.aufsicht}` : ', zum Beispiel in Ihrem Bundesland'}.`

/** Datenschutzhinweis nach Art. 13 und 14 DSGVO für Terminbuchung, Portal und Freigabe: [[Überschrift, Text, wichtig?], …].
    Das Widerspruchsrecht muss nach Art. 21 Abs. 4 getrennt von allem anderen stehen, deshalb der eigene, hervorgehobene Abschnitt */
export function hinweisAbschnitte(f = {}) {
  const fr = f.fristen || {}
  return [
    ['Wer ist verantwortlich?', wer(f)],
    ['Wofür verarbeiten wir Ihre Daten?', 'Für Ihre Terminanfrage, den Werkstattauftrag, Kostenfreigaben, Rechnungen und Ihre Nachrichten an uns (Art. 6 Abs. 1 Buchstabe b DSGVO). Rechnungen und Buchungsunterlagen bewahren wir auf, weil das Gesetz es verlangt (Buchstabe c). Fotos und Unterschriften bei der Annahme, Erinnerungen, zum Beispiel an die Hauptuntersuchung, und der Schutz unserer Systeme vor Missbrauch beruhen auf unserem berechtigten Interesse an sicherem Nachweis, gutem Service und sicherem Betrieb (Buchstabe f). Werbung erhalten Sie nur, wenn Sie eingewilligt haben (Buchstabe a) oder das Gesetz es erlaubt.'],
    ['Welche Daten sind das?', 'Name, Kontaktdaten, Kennzeichen, Fahrzeugdaten mit Fahrgestellnummer, Auftrags- und Rechnungsdaten, Ihre Nachrichten und, falls nötig, Fotos des Fahrzeugs und Unterschriften. Bei Leihwagen kommen Führerscheindaten dazu. Beim Aufruf dieser Seiten fallen technische Daten an, zum Beispiel IP-Adresse, Uhrzeit und Browser. Ohne Name und eine Kontaktmöglichkeit können wir Termine nicht bestätigen.'],
    ['Woher haben wir die Daten?', 'Meist von Ihnen selbst oder aus Ihrem Fahrzeugschein. Bringt jemand anderes das Fahrzeug, bekommen wir die Angaben von dieser Person, bei Unfallschäden auch von Versicherung, Gutachter oder Unfallgegner, bei Firmenfahrzeugen vom Unternehmen.'],
    ['Wer bekommt die Daten?', `Dienstleister, die unsere Werkstatt-Software, die Datenbank, die Webseite, den E-Mail-Versand und die Datensicherung betreiben, arbeiten nach unseren Weisungen. Das gilt auch für einen Online-Speicher für Rechnungskopien und einen Online-Kalender für Termine, wenn wir sie nutzen, zum Beispiel von Google. Soweit im Einzelfall nötig, geben wir Daten an die Prüforganisation (HU/AU), unser Steuerbüro und die Bank weiter, bei Unfallschäden mit Ihrer Zustimmung auch an die Versicherung. Schreiben wir uns über WhatsApp oder einen anderen Messenger, verarbeitet auch dessen Anbieter die Daten. Setzen wir zum Auslesen einen KI-Dienst ein, erhält er Fotos von Kennzeichen und Tacho sowie Belege und diktierte Arbeiten. Fotos vom Fahrzeugschein erhält er nicht, die lesen wir auf unserem eigenen Gerät aus. Wir prüfen die ausgelesenen Angaben. Entscheidungen über Sie trifft bei uns kein Computer allein.\n${DRITTLAND} Auf Wunsch nennen wir Ihnen die Dienstleister und schicken Ihnen eine Kopie dieser Garantien.`],
    ['Wie lange speichern wir?', [`Terminanfragen: ${ab(fr, 'terminanfragen', 6, 'nach dem Termin')}.`, `Chat und Nachrichten: ${ab(fr, 'chat', 36, 'nach der Nachricht')}.`, `Verschickte Erinnerungen: ${ab(fr, 'nachrichten', 36, 'nach dem Versand')}.`, `Fotos und Unterschriften: ${ab(fr, 'auftragsbeweise', 36, 'ab Jahresende')}.`,
      `Geburtsdatum und Führerscheinnummer bei Leihwagen: ${ab(fr, 'fahrerdaten', 12, 'nach der Rückgabe')}.`, `Unfalldaten und unterschriebene Dokumente: ${ab(fr, 'dokumente', 72, 'ab Jahresende')}.`, `E-Mail-Verlauf, Leihverträge und Widerrufe: ${ab(fr, 'schriftverkehr', 96, 'ab Jahresende')}.`,
      'Rechnungen und Buchungsbelege: 8 Jahre ab Jahresende (gesetzliche Pflicht).', `Übrige Kundendaten: ${ab(fr, 'kunden', 36, 'nach Ende des Jahres mit dem letzten Kontakt')}, dann löschen oder anonymisieren wir sie.`, 'In Datensicherungen verschwinden gelöschte Daten erst, wenn die alten Sicherungen ablaufen.'].join('\n')],
    ['Ihr Recht auf Widerspruch', 'Gegen Werbung können Sie jederzeit Widerspruch einlegen, ohne Gründe zu nennen. Wir nutzen Ihre Daten dann nicht mehr für Werbung.\nAuch gegen jede andere Verarbeitung, die auf unserem berechtigten Interesse beruht, können Sie jederzeit Widerspruch einlegen, wenn sich Gründe aus Ihrer besonderen Situation ergeben. Erinnerungen, zum Beispiel an die Hauptuntersuchung, beenden wir auch ohne Begründung.\nEine kurze Nachricht an uns genügt.', true],
    ['Ihre weiteren Rechte', 'Sie können Auskunft, Berichtigung, Löschung, Einschränkung und die Übertragung Ihrer Daten verlangen. Einwilligungen können Sie jederzeit widerrufen. Was bis dahin geschehen ist, bleibt rechtmäßig. Eine kurze Nachricht an uns genügt.'],
    ['Beschwerde', beschwerde(f)],
    ['Cookies und Tracking', 'Diese Seite verwendet keine Werbe- oder Analyse-Cookies. Im Kundenportal merkt sich Ihr Browser nach der Bestätigung einen Zugangsschlüssel, damit Sie die Angaben nicht jedes Mal eintippen müssen: bis Sie den Browser schließen, auf Wunsch 30 Tage. „Abmelden“ löscht ihn sofort.'],
  ]
}

/** Information nach Art. 13 DSGVO für die eigenen Leute, passend zu dem, was die App über sie speichert */
export function mitarbeiterAbschnitte(f = {}) {
  const fr = f.fristen || {}
  return [
    ['Wer ist verantwortlich?', wer(f)],
    ['Worum geht es?', 'Diese Information gilt für die Werkstatt-Software. Für die Personalakte und die Lohnabrechnung gibt es eigene Regeln.'],
    ['Welche Daten speichert die Software?', ['Zugang: Name, Funktion, E-Mail-Adresse, Rechte, Anmeldungen mit Uhrzeit und Art des Geräts.', 'Arbeitszeit: Kommen, Gehen, Pausen, Sollstunden, Stundenkonto und Abwesenheiten von/bis ohne Angabe des Grundes.', 'Arbeit: Zeiten je Auftrag, zugewiesene Aufträge, Notizen, Nachrichten und wer was wann geändert hat.',
      'Arbeitsschutz: Unterweisungen mit Unterschrift, Nachweise wie die Hochvolt-Befähigung, ausgegebene Schlüssel und Geräte.', 'Mitteilungen aufs Handy: eine technische Adresse des Geräts, nur wenn Sie Mitteilungen einschalten.', 'Der Standort wird nicht erfasst.'].join('\n')],
    ['Wofür und auf welcher Grundlage?', ['Für das Arbeitsverhältnis: Einteilung, Arbeitszeit, Abrechnung der Aufträge (Art. 6 Abs. 1 Buchstabe b DSGVO).', 'Weil das Gesetz es verlangt: Aufzeichnung der Arbeitszeit, Arbeitsschutz, Buchführung (Buchstabe c).', 'Aus berechtigtem Interesse am sicheren Betrieb: Schutz vor fremdem Zugriff und Nachvollziehbarkeit von Änderungen (Buchstabe f).'].join('\n')],
    ['Müssen Sie die Daten angeben?', 'Name, Zugang und Arbeitszeit brauchen wir, damit Sie mit der Software arbeiten können und wir unsere Pflichten erfüllen. Mitteilungen aufs Handy sind freiwillig.'],
    ['Wer bekommt die Daten?', `Im Betrieb sehen Kolleginnen und Kollegen, was sie für die Arbeit brauchen, zum Beispiel Namen und Einteilung. Mehr sieht nur, wer das Recht dafür hat. Betreiber von Datenbank, Webseite, E-Mail-Versand und Datensicherung arbeiten nach unseren Weisungen. Soweit nötig, erhalten Lohnbüro, Steuerbüro, Berufsgenossenschaft und Behörden Daten. Mitteilungen laufen über den Anbieter des Geräts oder Browsers, zum Beispiel Apple oder Google. Beim Diktieren wandelt der Anbieter des Browsers die Sprache in Text um. ${DRITTLAND} Auf Wunsch bekommen Sie eine Kopie dieser Garantien.`],
    ['Wie lange speichern wir?', [`Arbeitszeiten und Abwesenheiten: ${ab(fr, 'arbeitszeiten', 36, 'nach Ende des Monats')}. Der Stand des Stundenkontos bleibt.`, 'Sicherheitsprotokoll der Anmeldungen: 12 Monate.', 'Zugang, Unterweisungen und Nachweise: bis Ende der Beschäftigung und bis gesetzliche Fristen abgelaufen sind.', 'Einträge an Aufträgen und Rechnungen und das Änderungsprotokoll: so lange, wie sie als Nachweis nötig sind, bei Rechnungen 8 Jahre ab Jahresende.'].join('\n')],
    ['Ihr Recht auf Widerspruch', 'Gegen Verarbeitungen, die auf unserem berechtigten Interesse beruhen, können Sie jederzeit Widerspruch einlegen, wenn sich Gründe aus Ihrer besonderen Situation ergeben. Eine kurze Nachricht genügt.', true],
    ['Ihre weiteren Rechte', 'Sie können Auskunft, Berichtigung, Löschung, Einschränkung und die Übertragung Ihrer Daten verlangen. Einwilligungen können Sie jederzeit für die Zukunft widerrufen. Nachteile entstehen Ihnen dadurch nicht. Entscheidungen über Sie trifft die Software nicht.'],
    ['Beschwerde', beschwerde(f)],
  ]
}

/** Verzeichnis der Verarbeitungstätigkeiten (Art. 30 DSGVO) – Vorlage passend zu den Funktionen der App */
export const VERZEICHNIS = [
  ['Aufträge und Kundenverwaltung', 'Annahme, Reparatur, Abrechnung', 'Kunden, Fahrzeughalter', 'Kontakt-, Fahrzeug- und Auftragsdaten, Fotos, Unterschriften', 'Art. 6 Abs. 1 b, f', 'Betreiber der Datenbank; KI-Dienst für Fotos von Kennzeichen und Tacho sowie Diktate (nur wenn eingerichtet); Anbieter des Browsers bei Spracheingabe', 'siehe Löschfristen'],
  ['Rechnungen und Buchführung', 'Rechnung, Zahlung, Mahnung, DATEV', 'Kunden, Lieferanten', 'Rechnungs- und Zahlungsdaten', 'Art. 6 Abs. 1 b, c; § 147 AO, § 14b UStG', 'Steuerbüro, Bank, Finanzamt', 'Belege 8 Jahre, Bücher und Abschlüsse 10 Jahre'],
  ['Online-Termin und Kundenportal', 'Terminbuchung, Freigabe, Nachrichten', 'Kunden, Interessenten', 'Name, Kontakt, Kennzeichen, Nachrichten', 'Art. 6 Abs. 1 b', 'Betreiber von Datenbank und Webseite', 'siehe Löschfristen'],
  ['Erinnerungen und Werbung', 'HU, Service, Aktionen', 'Kunden', 'Name, E-Mail, Telefon, Einwilligung', 'Art. 6 Abs. 1 a, f; § 7 UWG', 'E-Mail-Dienst; Anbieter des Messengers, wenn darüber geschrieben wird', 'bis Widerspruch, siehe Löschfristen'],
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
  ['WhatsApp, Telegram, Signal', 'nur wenn du Kunden darüber schreibst. Die App öffnet dort nur Nummer und Text. Schreibe nur, wenn der Kunde diesen Weg möchte, am besten vom Firmenhandy mit WhatsApp Business und ohne Zugriff auf private Kontakte', false],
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
