# Testfälle

## Teil 1: automatisch (`npm run test:praxis`, etwa 1 Minute)

Die echte App läuft im Browser gegen ein nachgebautes Supabase: dieselbe Datenbankstruktur, dieselben Rechte, Anmeldung und Dateiablage. Es startet leer, wie ein neuer Betrieb. Deine echte Datenbank wird nicht angefasst.

| Nr. | Testfall | Erwartet |
|---|---|---|
| A1 | Mit falschem Passwort anmelden | Verständliche Meldung, kein Zugang |
| A2 | Erstes Konto anmelden | Ist Chef, wird zu den Firmendaten geführt |
| A3 | Firmendaten speichern | Stehen richtig in der Datenbank |
| A4 | Alle Seiten im leeren Betrieb öffnen | Keine Fehlermeldung |
| B1 | Kunde und Fahrzeug anlegen | Kundennummer vergeben, Fahrzeug sichtbar |
| B2 | 5 Ölfilter einbuchen | Bestand 5 |
| B3 | Check-in am Handy mit Fotos und Unterschrift | Auftrag, km-Stand und Fotos gespeichert |
| B4 | Teil und Arbeitszeit abrechnen | 115,49 € netto, 137,43 € brutto |
| B4a | Festschreiben, obwohl Anschrift oder Steuernummer der Werkstatt fehlen | Geht nicht, Hinweis nennt die fehlenden Angaben |
| B5 | Rechnung festschreiben | Nummer vergeben, PDF abgelegt, Bestand 4, ausgetauschte Datei fällt auf |
| B6 | Festgeschriebene Rechnung an der App vorbei ändern oder löschen | Datenbank lehnt ab |
| B7 | 100 € bar, Rest mit Karte, dann Storno | Rest 37,43 € vorgeschlagen, Gegenrechnung mit eigener Nummer |
| B8 | Rechnungskette prüfen, CSV laden | Keine Abweichung, Datei kommt |
| B9 | Dateiablage fällt beim Festschreiben aus | Klare Meldung, PDF wird beim nächsten Öffnen nachgeholt |
| B10 | Käufer bringt ein Auto, das beim Vorbesitzer hinterlegt ist | Hinweis in Schritt 1, neuer Kunde mit eigenem Eintrag, alter Eintrag stillgelegt, alte Aufträge bleiben |
| C1 | Neues Mitarbeiterkonto meldet sich an | Sieht nichts, bis der Chef freischaltet |
| C2 | Mitarbeiter öffnet alle Seiten und ändert die IBAN | Seiten laufen, IBAN bleibt unverändert |
| C3 | Zwei Geräte schreiben direkt nacheinander fest | Keine doppelte Nummer, keine Lücke |
| C4 | Konto sperren, Anmeldung älter als 30 Minuten | App fragt erneut nach dem Passwort |
| C5 | Gesperrter Mitarbeiter lädt neu | Kommt nicht mehr hinein |
| C6 | Notsperre | Mitarbeiter und Terminbuchung zu, Chef arbeitet weiter |
| C7 | Zwei-Faktor einrichten, neu anmelden | Falscher Code abgelehnt, richtiger angenommen |
| D1 | Kunde gibt über Link frei | Klappt ohne Anmeldung, sonst sieht er nichts |
| D2 | Sicherung mit Passwort laden und wieder einlesen | Vollständig |
| D3 | Ohne Netz arbeiten | Halle zeigt den letzten Stand, Eingabe bleibt beim Speicherfehler erhalten |
| D4 | Abmelden | Keine Kundendaten mehr auf dem Gerät |
| E1 | Betrieb mit 2300 Fahrzeugen | Check-in findet jedes, obwohl der Server je Abfrage nur 1000 Zeilen liefert |
4
| E2 | Chat mit 320 Nachrichten, 620 Kunden, 35 Aufträge eines Kunden | Neueste Nachrichten sind zu sehen, ein gescheiterter Text bleibt stehen, jeder Kunde ist beim Bonus wählbar, ältere Aufträge lassen sich nachladen |
| E3 | Server gestört, während Übersicht, Suche, Datenauskunft oder Kundenfreigabe laden | Jede Stelle sagt, was fehlt; keine unvollständige Auskunft; ohne Widerrufsbelehrung kann der Kunde nicht beauftragen |
| E4 | Kollege war am zweiten Gerät schneller (Auftrag fertig oder storniert, Bankumsatz zugeordnet); Uhr lässt sich nicht starten | Nichts wird überschrieben, die Meldung sagt warum, die Seite zeigt den neuen Stand; Status gilt auch ohne Uhr, wird aber gesagt |
| E5 | Beträge mit Tausenderpunkt eintippen („1.200“, „1.234,50“, „120.500 km“), Felder nur durchklicken | „1.200“ wird nachgefragt statt als 1,20 € gespeichert; Eindeutiges stimmt; Durchklicken ändert nichts |
| E6 | DATEV-Paket laden, während jemand eine Rechnung festschreibt; Netz bricht beim Ablegen des PDFs ab; Vermerk scheitert | Hinweis statt veraltetem Paket; nächster Versuch klappt; keine Datei ohne Vermerk; danach Warnung vor doppeltem Export |
| E7 | Check-in anfangen, Seite verlieren; inzwischen wechselt der Halter oder das Fahrzeug wird gelöscht; weitermachen | Neuer Halter mit Hinweis statt Auftrag auf den alten; bei gelöschtem Fahrzeug klare Meldung |
| E8 | Passwort vergessen (auch mit unbekannter Adresse), Link öffnen, neu laden, zu kurzes und altes Passwort; Passwort in den Einstellungen ändern | Gleiche Antwort für jede Adresse; ohne neues Passwort geht es nicht weiter; andere Geräte sind abgemeldet |
| E9 | Eine Seite stürzt ab; falscher Link; langsames Netz mit Doppeltipp | Meldung statt weißer Seite, Chef sieht den Fehler ohne Namen; „Seite nicht gefunden“; nur ein Eintrag |
| E10 | Konto freischalten, Rechte ankreuzen („Nur Werkstatt“, dann „Bank“ dazu) | Mitarbeiter sieht nur seine Bereiche, der Rest läuft ohne Fehler; Bank bringt Rechnungen mit |
| E28 | Rechte-Vorlage merken und beim zweiten Konto verwenden, Menü am PC ordnen, Angebot ins Kundenportal stellen, Netz weg | Beide Konten haben dieselben Rechte, Menü am Handy desselben Kontos gleich und beim Kollegen unverändert, Portal zeigt den letzten Stand mit Uhrzeit |
| E29 | Stempeluhr: „Woran?“ aufklappen, auf eine Arbeit stempeln, zur nächsten wechseln, ausstempeln; im Auftrag eine Zeit anders zuordnen | Je Arbeit ein eigener Abschnitt, keine Zeit doppelt, Kollegen können fremde Zeiten nicht ändern |
| E30 | Bestand zählen, während ein Kollege Teile verbaut; Auftrag mit offener Anfrage abrechnen und gleichzeitig stornieren | Der gezählte Bestand stimmt danach; vor dem Abrechnen kommt eine Rückfrage; der stornierte Auftrag bleibt storniert, keine Rechnung |
| E31 | In einem alten Auftrag einen niedrigeren km-Stand eintragen; während eine Seite offen ist, am zweiten Gerät ein Angebot zusagen, einen Termin verlegen, eine Rechnung bezahlen | Der km-Stand am Fahrzeug bleibt; Zusage und verlegter Termin bleiben, mit Meldung; es entsteht keine Mahnung |
| E32 | Neuen Kunden und neuen Auftrag speichern, während das Netz genau nach dem Speichern abreißt, dann noch einmal speichern | Es gibt den Kunden und den Auftrag genau einmal, mit der letzten Eingabe |
| E33 | Lieferschein auslesen, zwei Positionen übernehmen, während das Netz nach dem Speichern abreißt, dann noch einmal übernehmen | Jede Position steht genau einmal da, mit der zuletzt eingegebenen Menge |
| E34 | Aktionstag online buchen und übernehmen, dasselbe Kennzeichen beim zweiten Kunden anlegen, Halterwechsel wählen | Der Festpreis steht auf den Cent im Auftrag, das Auto ist nur noch beim neuen Halter aktiv |
| E35 | Bei langsamem Netz den Preis einer Position zweimal kurz nacheinander ändern | Der zweite Preis ist gespeichert, keine Rückfrage wegen „jemand anderes“ |
| E36 | Neuen Kunden im Check-in mit bekannter Telefonnummer aufnehmen; Termin mit fehlendem Teil ansehen | Die App schlägt den vorhandenen Kunden vor, das Auto kommt zu ihm. Am Termin steht „Teile fehlen“, nach dem Einbuchen „Teile da“ |
| E37 | Schlüsselfach eintragen, in dem schon ein Schlüssel liegt | Die App nennt das andere Auto und schlägt ein freies Fach vor; in der Halle steht die Liste |
| E38 | Auto auf „Fertig“ setzen, abbrechen, noch einmal mit einem geprüften Punkt | Abbrechen ändert nichts; danach stehen Ergebnis, Name und Uhrzeit im Auftrag. Mit leerer Liste fragt die App nicht |
| E39 | Termin für morgen unter Terminplan → Erinnern per SMS erinnern; Tagesabschluss öffnen | „per SMS erinnert“ steht dabei; der Tagesabschluss nennt offene Punkte, Geld nur mit dem Recht „Rechnungen“ |
| E40 | Büro → Team → Arbeitszeit einschalten. Dann mit einem Mitarbeiter-Konto in der Stempeluhr „Kommen“ und „Gehen“ tippen und Büro → Team und Nachweise ansehen | Der Mitarbeiter sieht nur sein eigenes Konto. „Nicht da“ steht ohne Grund im Terminplan. Unterschreiben kann er nur für sich, ein Gerät mit Mangel ist gesperrt | ☐ |
| E41 | Am Computer in Chrome: Einstellungen → Datensicherung → Ordner wählen, einmal „Dieser Computer“, einmal „Google Drive“. Dann eine Rechnung festschreiben | Nach wenigen Sekunden liegen PDF und E-Rechnung in beiden Ordnern unter Jahr und Monat, und Google Drive lädt sie hoch | ☐ |
| E42 | Portal-Link eines Kunden am eigenen Handy in einem privaten Fenster öffnen, erst eine falsche, dann die richtige Hausnummer eingeben | Vorher steht nur der Name der Werkstatt da. Die falsche Angabe öffnet nichts, die richtige zeigt das Portal. „Abmelden“ schließt es wieder | ☐ |
| E43 | Datenschutz → Löschfristen öffnen. Mit einem Mitarbeiterkonto ohne Rechte Nachweise → Mitarbeiter öffnen | Fristen für Arbeitszeiten, Posteingang und Datenschutz-Vorgänge sind da. Der Mitarbeiter sieht nur seine eigenen Nachweise | ☐ |
| E44 | Datenschutz → Impressum und Hinweise: „Information für Mitarbeiter“ als PDF laden. Löschfristen überschreiten, falsche USt-IdNr. eintragen | Das PDF hat eine Zeile für den Empfang. „Heute zu tun“ erinnert an die Frist, die USt-IdNr. wird gemeldet | ✅ |
| E45 | Arbeitszeitkonto mit 12,5 Stunden an einem Tag, 30 Minuten Pause und kurzer Nacht danach öffnen | Die Hinweise zum Arbeitszeitgesetz stehen am jeweiligen Tag | ✅ |
| E46 | Kundenbindung öffnen: ein Kunde mit Einwilligung, einer ohne, ein Betrieb ohne | WhatsApp gibt es nur mit Einwilligung. Anrufen geht auch beim Betrieb. Der Text nennt Absender und Abmelden | ✅ |
| E30 | Kunde mit PLZ „12“, Fahrzeug ohne Kennzeichen, Lieferant mit falscher IBAN, Zahlung über 5.000 € auf eine kleine Rechnung, Leihwagen mit abgelaufener HU ausgeben | Meldung am Feld, Zahlung fragt nach und zeigt Guthaben, Ausgabe gesperrt; ein unbenutztes Fahrzeug lässt sich löschen, eines mit Auftrag nicht |

Grenze: Die Testdatenbank bearbeitet Anfragen nacheinander. Zwei wirklich gleichzeitige Verbindungen (C3) prüft nur ein Versuch am echten Supabase.

## Teil 2: von Hand an der echten App

Nur mit Testdaten. Keine Testrechnung festschreiben: Sie bekommt eine Nummer und lässt sich nicht mehr löschen.

| Nr. | Schritt | Erwartet | Erledigt |
|---|---|---|---|
| H1 | Am Handy: Check-in für „Test Beispiel“, vier Fotos rund ums Auto, unterschreiben | „… angenommen“ erscheint | ☐ |
| H2 | Am Rechner denselben Auftrag öffnen | Fotos und Annahmeprotokoll sind da | ☐ |
| H3 | Rechnungsentwurf erstellen, „Vorschau“ antippen | Adresse, Beträge und Steuer stimmen | ☐ |
| H4 | Den Entwurf wieder löschen | Entwurf ist weg | ☐ |
| H5 | Handy in den Flugmodus, „Halle“ öffnen | Letzter Stand ist zu sehen | ☐ |
| H6 | Einstellungen → Datensicherung | Neue automatische Sicherung von heute Nacht | ☐ |
| H7 | Einstellungen → Angemeldete Geräte | Nur deine eigenen Geräte | ☐ |
| H8 | Am Handy abmelden | Anmeldeseite erscheint | ☐ |

Noch nicht prüfbar, weil in Supabase nicht eingerichtet: E-Mail-Versand, Abruf der Lieferscheine, automatisches Auslesen, Nachrichten aufs Handy.
