# Nachtplan

## Regeln für jeden Schritt
1. Ein Punkt = ein kleiner Schritt = ein Commit = ein Rückkehrpunkt (`stand-NNN`).
2. Erst alle Tests grün (`node --test`, Datenbank, Praxis, Browser), dann hochladen, dann GitHub-Prüfung abwarten. Rot: zuerst reparieren, sonst mit `git revert` zurücknehmen. Nichts Neues auf Rotem bauen.
3. Nichts löschen: keine Seiten, Funktionen oder Daten entfernen. Geschichte nie umschreiben, kein `push --force`, alte Rückkehrpunkte bleiben.
4. Datenbank nur als neue, mehrfach ausführbare Datei in `supabase/migrations`. Sie darf nur ergänzen. Eingespielt wird nichts.
5. Nicht anfassen: echtes Supabase, Netlify, Konten, Schlüssel, Rechtstexte, Rechnungslogik und Zahlen.
6. Was eine Entscheidung braucht, kommt unter „Für den Morgen“ und wird übersprungen.
7. Keine neuen Bibliotheken.

## Zurückkehren
- Ansehen, ohne etwas zu verändern: auf GitHub unter „Tags“ einen Stand öffnen.
- Zurückholen: Claude sagen „geh zurück auf stand-486“. Das wird als neuer Schritt obendrauf gelegt, die neuere Fassung bleibt erhalten.

## Offen
- [ ] Mehrfachauswahl in Listen (Wunsch 24.12., gemeint war wohl der Kontaktweg, nachfragen): z. B. mehrere Aufträge oder Artikel markieren und gemeinsam ändern

### Rückmeldung vom 25.12. (Liste des Nutzers, vollständig)
Erledigt in 546: Portal-Link des falschen Kunden, Suche im Check-in, einziges Auto gleich gewählt, Annahmeprotokoll auffindbar, Stempelzeiten je Tag.

Als Nächstes (547, Eingaben):
- [x] HU nur Monat und Jahr, Datumsfelder am Fahrzeug frei eintippbar, km-Datum von selbst
- [x] Prüfziffer der FIN (Feld 3 im Fahrzeugschein)
- [x] BIC groß, IBAN in Vierergruppen und geprüft

Danach (548, Check-in, Freigabe, Kontakt):
- [x] Profil unter 2,5 mm rot; nur Mängel antippen, der Rest gilt als in Ordnung
- [x] Kein Endpreis, solange bei einer Zusatzarbeit der Preis fehlt
- [x] Textbausteine in der Freigabe; Anfrage erneut stellen; mehrere Anfragen auf einmal schicken, auch direkt nach dem Check-in
- [x] Alle Kontaktwege überall: WhatsApp, Telegram, Signal, SMS, E-Mail, auch im Browser am Computer

Ohne Datenbank machbar:
- [x] Kundenportal direkt am Auftrag zeigen und schicken
- [x] Hinweis im Browser des Kunden bei neuer Nachricht, solange der Tab offen ist
- [x] Einfügen von Bildern und Dateien: Ziehen geht schon auf jedes Datei-Feld, Einfügen mit Strg+V fehlt
- [x] Zusatzarbeiten allgemein stärker anbieten
- [x] Ausgewählten Kunden und Auftrag deutlicher zeigen
- [x] Bremsflüssigkeit: Fälligkeit am Fahrzeug, im Check-in und bei den Erinnerungen
- [x] Zu bestellen: Übersicht, was fehlt, und Teilebeschaffung in einem Ablauf
- [x] Kurzbefehle im Auftrag, Tastaturbedienung an- und abschaltbar
- [x] Übersicht anpassbar (gab es schon) und breite Bildschirme
- [x] Halle, Hof und geparkte Autos als Bild; Werkstatt und Bühnen einstellbar

Braucht eine Datenbank-Änderung (Einspielen nur mit Ja):
- [x] km-Stände mit Datum als eigene Historie am Auto
- [x] Chats löschen (Aufbewahrung klären)
- [x] Aufträge zusammenführen
- [x] Mechaniker und Berater am Auftrag hinterlegen (Migration 103, eingespielt am 26.12.2026)
- [x] Rechte noch feiner je Person
- [x] Einwilligung Datenschutz im Kundenportal (Text klären)
- [x] Name statt E-Mail anzeigen; angemeldet wird weiter mit E-Mail (Entscheidung des Nutzers vom 25.12.2026)

### Ausbauplan vom 28.12.2026 (30 Punkte, vom Nutzer freigegeben)
Je Punkt ein eigener Stand. Datenbank-Änderungen sammeln, eingespielt wird je Etappe einmal und nur mit Ja. Nach jeder Etappe live gehen und ausprobieren, dann weiter.

Etappe 1, täglicher Ablauf (Start freigegeben):
- [x] Doppelte Kunden auch im Check-in melden
- [x] 9 Teile-Ampel am Termin
- [x] 17 Schlüsselplatz: Fach gab es schon, ergänzt werden Ändern im Auftrag, Warnung bei belegtem Fach und die Übersicht
- [x] 11 Endkontrolle vor „Fertig“ (Drehmoment, Probefahrt, Serviceanzeige, Fehlerspeicher; in den Einstellungen änderbar)
- [x] 30 Tagesabschluss
- [x] 7 Terminerinnerung am Vortag

Etappe 2, Team und Pflichten (Start freigegeben). Wochenstunden und Geräteliste trägt der Betrieb selbst ein:
- [x] 8 Abwesenheit im Plan (ohne Grund, nur „nicht da“)
- [x] 10 Arbeitszeitkonto, am Anfang ausgeschaltet
- [x] 20 Geräteprüfungen
- [x] 21 Unterweisungen mit Unterschrift
- [x] 22 Hochvolt- und Klima-Nachweis
- [x] 23 Entsorgungsnachweise und Kältemittel
- [x] 24 Werkzeugausgabe
- [x] Zusatzwunsch: Ausgangsrechnungen als PDF und E-Rechnung automatisch lokal und in Google Drive ablegen
- [x] Zusatzwunsch: Kundenportal nur mit zweitem Nachweis
- [x] Zusatzwunsch: DSGVO-Auskunft, Löschung und Fristen vollständig
- [x] Zusatzwunsch: Portal-Nachweis gegen Erraten härten
- [x] Zusatzwunsch: Datenschutztexte vervollständigen

Etappe 3, Kunden und Lager: 6 Warteliste, 13 Reklamation am alten Auftrag, 25 Seriennummern, 26 Preisvergleich der Händler, 27 Zufriedenheitsfrage, 18 Hol- und Bringservice, 19 Warteraum-Bildschirm ohne Namen
Etappe 4, Annahme ohne dich: 16 Nachtannahme, 12 Schadensvideo. Braucht: geprüften Auftragstext, mehr Speicher
Etappe 5, Geld (erst nach Freigabe durch den Steuerberater): 5 Monatsrechnung, 3 Ratenzahlung, 1 Anzahlung, 28 Gutscheine, 29 Wartungsvertrag, 4 Lastschrift (Gläubiger-ID), 2 online bezahlen (Zahlungsanbieter)
Etappe 6, große Ausbauten: 15 Gebrauchtwagen (Steuerberater), 14 Arbeitswerte und Teiledaten (Lizenzvertrag)

### Plan vom 01.01.2027: übersichtlicher, Sprache, externe KI
- [x] Teil A: Menü mit fünf Bereichen, Startseite, ein großer Knopf im Auftrag, Ansicht je Rolle
- [ ] Teil B: Sprache in der App, jede Aktion wird bestätigt (vorher Datenschutz der Spracherkennung klären)
- [ ] Teil C: Anbindung externer KI über MCP, zuerst nur lesen, erst Test am Handy (Spracherkennung der Anbieter unsicher)

## Für den Morgen (braucht dein Ja)
- Etiketten am echten Drucker probieren: Größe der Rolle einstellen, Ränder „Keine“, 100 %. Im QR-Code steht nur eine Kennung, die normale Handykamera öffnet damit nichts; gescannt wird in der App
- Checks: Passen die Punkte je Check? Eigene Prüflisten des Betriebs bräuchten eine Datenbank-Änderung
- E-Mail direkt senden: eingebaut, aber in Supabase fehlen die Funktion `mail-senden` und die Zugangsdaten des Postfachs (gibt der Nutzer selbst ein)
- Netlify steht seit 24.12. auf öffentlich (Auftrag des Nutzers), Tester bekommen eigene Konten
- Netlify: Dort läuft Stand 532. Stand 533 (Halten-Knopf auf langsamen Geräten) liegt als `einspielen/app-stand-533.zip` bereit, Nutzer sagt „Später“ (24.12.)
- Plan für den Skin „Cupertino“ freigeben: siehe CUPERTINO-PLAN.md, am Ende stehen drei Fragen
- Speisekarte mit echtem Handscanner erproben
- Fahrzeughistorie nach einem Halterwechsel: Heute sieht man beim neuen Kunden nur, was seit dem Wechsel gemacht wurde. Soll dort auch die Technik von vorher stehen (ohne Namen des Vorbesitzers)?
- Aktionstag: 40 Minuten Arbeit bei Terminen alle 30 Minuten zählt heute als „Autos direkt hintereinander“ (18 am Tag). Kommen die Kunden pünktlich zum Termin und warten, passen nur 12. Was soll die App zeigen?

## Erledigt
| Rückkehrpunkt | Was |
|---|---|
| `stand-485` | Stempeluhr, vor dem neuen Bühnenplan |
| `stand-486` | Bühnenplan, Ziehen mit Uhrzeit, EK-Preise, Auftrag am Handy |
| `stand-487` | Speisekarte und Scannen |
| `stand-488` | Scannen in der Halle versteht Bühnen-Aufkleber und Kartennummern |
| `stand-489` | Erinnerung an Kleinigkeiten beim Fertigmelden |
| `stand-490` | Bühnenplan zum Ziehen auch im Leitstand |
| `stand-491` | Leitstand kurz und geordnet |
| `stand-492` | Preisfelder einheitlich mit zwei Nachkommastellen |
| `stand-493` | Karten mit der Tastatur verschieben |
| `stand-494` | Kundenakte und Rechnung am Handy aufgeräumt |
| `stand-495` | Check-in am Handy kürzer: Bereiche klappen nacheinander auf |
| `stand-496` | GitHub: hängender Browser-Download wird neu versucht |
| `stand-497` | Monatsübersicht: Was Kleinigkeiten und Mehraufwand gebracht haben |
| `stand-498` | Lange Listen zeigen erst den Anfang, Rest auf Knopfdruck |
| `stand-499` | Leitstand lädt schneller |
| `stand-500` | Plan für den Skin „Cupertino“ geschrieben, nichts gebaut |
| `stand-501` | Einstellungen am Handy in Bereichen zum Aufklappen |
| `stand-502` | Nachkalkulation und Steuerberater am Handy kompakt |
| `stand-503` | Check-in, Leihwagen und Cockpit laden schneller |
| `stand-504` | Übersicht: kurze Listen, die sagen, wie viel noch kommt |
| `stand-505` | Keine Liste hört mehr still bei 50 auf |
| `stand-506` | Ältere Mahnungen, Bestellungen, Nachrichten und Tickets erreichbar |
| `stand-507` | Artikel und Speisekarte am Handy kompakt |
| `stand-508` | Größere Tippflächen am Handy und Tablet |
| `stand-509` | Dialoge am Handy: Titel und Schließen bleiben stehen |
| `stand-510` | Lesbarkeit in allen Skins nachgemessen, Handy-Ansicht fest im Test |
| `stand-511` | Großer Betrieb durchgemessen, Erinnerungsliste gekürzt |
| `stand-512` | Leere Seiten sagen, wie es weitergeht |
| `stand-513` | Mitarbeiter ohne Rechte sehen nur Knöpfe, die auch gehen |
| `stand-514` | Sehr lange Namen und Texte brechen um, keine Seite wird zu breit |
| `stand-515` | Abgebrochenes Laden: deutsche Meldung und Knopf „Erneut versuchen“ |
| `stand-516` | Dialoge und Suchfelder vollständig mit der Tastatur bedienbar |
| `stand-517` | Teile ohne Maus zuordnen, markierte Zeile gut sichtbar |
| `stand-518` | Schrift wächst mit der Browser-Einstellung, bis 200 % bleibt alles bedienbar |
| `stand-519` | Zweimal schnell getippt legt nichts doppelt an |
| `stand-520` | Zahlen mit Komma, Punkt und € werden überall gleich verstanden |
| `stand-521` | Reparatur: Handy-Ansicht passt auch bei breiter Geräteschrift (518 war auf GitHub rot) |
| `stand-522` | Tablet über Nacht: morgens steht der richtige Tag da; HU erst am Folgetag überfällig |
| `stand-523` | Zurück-Taste schließt zuerst das offene Fenster |
| `stand-524` | Zwei Geräte gleichzeitig: Rückfrage statt stillem Überschreiben, in allen Formularen |
| `stand-525` | Planungsrechner von Hand nachgerechnet, Aufrunden berichtigt |
| `stand-526` | Suche findet Kennzeichen, Umlaute und Telefonnummern in jeder Schreibweise |
| `stand-527` | GitHub prüft gleichzeitig statt nacheinander |
| `stand-528` | Drucken: nichts abgeschnitten, keine „?“ in Namen, Listen ohne Menü |
| `stand-529` | Monats- und Jahreswechsel: letzter Tag des Monats fehlt nicht mehr bei fremder Uhrzone, zwei Auswertungen gehen über 1.000 Rechnungen |
| `stand-530` | Fahrzeughistorie je Auto mit Artikelnummern, Nummern auch im Auftrag und in der Halle |
| `stand-531` | Uhrzeiten und Leihwagen-Tage immer in Werkstattzeit, unmögliche Rückgabedaten werden abgelehnt |
| `stand-532` | Neue Optik: Nachtschicht, eigene Firmenfarbe, Effekte einstellbar, Halten statt Klicken |
| `stand-533` | Dateien einlesen: leer, zu groß, falsche Sorte oder beschädigt gibt klare Meldung, nichts halb angelegt |
| `stand-534` | Kontaktwege mehrfach wählbar, WhatsApp/SMS/E-Mail an Auftrag, Halle, Kunde; kurzer Check-in; Übernahme mit 1.150 Artikeln geprüft |
| `stand-535` | Etiketten: Ölzettel, Bremsflüssigkeit, Klima u. a., Schlüsselanhänger, freier Text, Reifen auf jeder Rolle; QR im Auto scannen |
| `stand-536` | Checks für Autos: Winter, Frühjahr, Urlaub, HU-Vorprüfung, Gebrauchtwagen, mit Prüfbericht als PDF |
| `stand-537` | Stillgelegte Kunden und Autos: keine Auswahl, keine Erinnerung, weiter auffindbar; ein QR-Code je Auto |
| `stand-538` | Etiketten: 17 Rollengrößen, A4-Bögen, vier Gestaltungen, eigene Vorlagen mit Platzhaltern |
| `stand-539` | Eigene Etikettenvorlagen auf allen Geräten gleich (Migration 100, am 24.12. ins echte Supabase eingespielt) |
| `stand-540` | Kurzbefehle: Leiste unten mit Ziffern, `?` zeigt alle Kürzel |
| `stand-541` | Angefangene Einstellungen überleben den Seitenwechsel, Hinweis auf Ungespeichertes |
| `stand-542` | Fenster fragen nach, bevor Getipptes verloren geht |
| `stand-543` | Vertippte Zahlen löschen nichts mehr, DATEV und Online-Buchung behalten Angefangenes |
| `stand-544` | Selbst speichernde Felder: Fehler bleibt sichtbar, Zurück-Taste verliert nichts |
| `stand-545` | Design „Altes Programm“ aus der Demo, neuer Standard, Kundenseiten bleiben schlicht |
| `stand-546` | Portal-Link immer vom richtigen Kunden, Check-in-Suche, Annahmeprotokoll auffindbar, Stempelzeiten je Tag |
| `stand-547` | HU als Monat, Datum frei getippt, FIN-Prüfziffer, IBAN und BIC |
| `stand-548` | Durchsicht schneller, Freigaben mit Bausteinen und zusammen senden, alle Kontaktwege |
| `stand-549` | Werkstatt-Speisekarte 1–200, Preise änderbar, Karte für Kunden; Fahrzeugschein-Scanner ohne KI-Dienst |
| `stand-550` | Fahrzeugschein als Maske mit allen Feldern und HU (Migration 101, eingespielt am 25.12.2026); Push-Auslöser (Migration 102, eingespielt) |
| `stand-551` | Fahrzeugschein-Scanner richtet schiefe Fotos gerade, zoomt heran und liest zweimal |
| `stand-552` | Kundenportal am Auftrag, Hinweis beim Kunden, Einfügen mit Strg+V, Bremsflüssigkeit, Teile für alle Aufträge, Tasten im Auftrag |
| `stand-553` | km-Stände je Auto, breite Bildschirme, Mechaniker und Berater am Auftrag (Migration 103, eingespielt am 26.12.2026) |
| `stand-554` | Mehrfachauswahl, zweites Fenster, Namen im Team, Rechte je Funktion, Chats löschen, Einwilligung im Portal, Aufträge zusammenführen, Bühnenplan als Bild (Migrationen 104 bis 106, eingespielt am 26.12.2026); enthält auch 553 |
| `stand-555` | Inhaber-Konto geschützt, Notfall-Codes zum Ausdrucken (Migration 107, eingespielt am 26.12.2026) |
| `stand-556` | Stempeluhr: Karte „Arbeitszeit“ vervielfachte sich, solange die Uhr lief |
| `stand-557` | Werkstatt frei einrichten (Migration 108, eingespielt am 26.12.2026), dritter Bildschirm für Eingaben, Vorgänge in einem Reiter, Positionen farbig und frei ziehbar |
| `stand-558` | Positionen ziehen: eine Anfrage, alles oder nichts (Migration 109, eingespielt am 26.12.2026); alte offene Vorgänge immer in der Liste |
| `stand-559` | Angebot sichern und im Kundenportal bestätigen, Portal aufklappbar, Einstellungen gegliedert, eigene Rechte-Vorlagen, Menü und Seiten frei ordnen (Migrationen 110 bis 112, eingespielt am 27.12.2026) |
| `stand-560` | Ampel für den Ablauf, Stempeln auf Arbeiten im Auftrag, Uhrzeiten in Viertelstunden, Paket-Favoriten im Check-in, Wareneingang neben dem Auftrag (Migration 113, eingespielt am 27.12.2026) |
| `stand-561` | Prüfbefunde vom 27.12.2026: Eingaben geprüft, Korrigieren und Löschen, Guthaben, Abmelden nur am Gerät, Tablet-Ansicht (Migration 114, eingespielt am 27.12.2026) |
| `stand-562` | Browserprüfung auf GitHub in drei statt zwei Teilen, damit sie in der Zeit bleibt |
| `stand-563` | „Nachtschicht“ ist das Standard-Aussehen, hell oder dunkel wie das Gerät. Wer schon gewählt hat, behält seine Wahl |
| `stand-564` | Freigabe: Die Auswahl „Aus der Speisekarte“ wartet, bis die Speisekarte geladen ist, statt leer zu bleiben |
| `stand-565` | Seitenleiste mit klappbaren Gruppen, Angebote/Aufträge/Rechnungen eigene Punkte; Auftragsliste in Abschnitten mit nächstem Schritt; Auftrag am PC in Reitern; kurzer Weg vom Check-in zum Rechnungsentwurf |
| `stand-566` | Lager als eigene Seite, getrennt vom Wareneingang; Online-Termin im Kundenportal zum Antippen; Positionen im Auftrag eng, Überschriften nur einmal oben |
| `stand-567` | Kundenportal in vier Ansichten, Google Kalender im Terminplan (nur lesen), Migration 115 |
| `stand-568` | Seitenleiste schmal oder ausgeblendet; Netto, Steuer und Endbetrag bleiben im Auftrag beim Scrollen stehen |
| `stand-569` | Google Kalender: wenig Rechenzeit, robust, Fehler sichtbar; Online-Buchung prüft nur den gewählten Tag |
| `stand-570` | „Gelesen“ erst, wenn der Kunde die Nachricht wirklich im Bild hat; Portal fragt im Hintergrund seltener nach |
| `stand-571` | Inventur rechnet mit dem Bestand von jetzt; Abrechnen belebt keinen stornierten Auftrag; Rückfrage bei offener Anfrage |
| `stand-572` | Veraltete Seiten überschreiben nichts: km-Stand, Angebotszusage, Termine und Bühnen, Mahnungen |
| `stand-573` | Netzabriss beim Speichern: Der zweite Versuch legt Kunde, Auto, Auftrag, Freigabe und mehr nicht doppelt an |
| `stand-574` | Importe zählen nichts doppelt: Sammelbuchungen im Kontoauszug, ausgelesene Lieferscheinzeilen |
| `stand-575` | Testbericht, Teil 1: Festpreis aus der Buchung, doppelte Autos und Kunden, Ausland, Zahlungsdatum, Datenschutz, Rückfragen |
| `stand-576` | Testbericht, Teil 2: schnelle Änderungen, Paketwarnung, Meldungen, Handyknopf, Anleitung zum Zurückspielen |
| `stand-577` | Etappe 1: doppelte Kunden im Check-in, Teile-Ampel am Termin, Ausbauplan eingetragen |
| `stand-578` | Etappe 1: Schlüsselfach im Auftrag ändern, Warnung bei belegtem Fach, Schlüsselliste in der Halle |
| `stand-579` | Etappe 1: Endkontrolle vor „Fertig“, Liste in den Einstellungen, Migration 116 |
| `stand-580` | Etappe 1: Tagesabschluss auf einer Seite, druckbar |
| `stand-581` | Etappe 1: Kunden an den Termin erinnern, auf Wunsch automatisch per E-Mail |
| `stand-582` | „Weiter“ im Check-in wartet auf die Kundensuche; Zieh-Test berichtigt (GitHub war bei 581 rot) |
| `stand-583` | Etappe 2: nicht da im Plan, Arbeitszeitkonto, Geräteprüfungen, Werkzeugausgabe, Unterweisungen, Nachweise, Entsorgung, Migration 117 |
| `stand-584` | Etappe 2 gehärtet: Arbeitszeitkonto viel schneller, vergessenes Gehen, Rechte beim Freigeben und Einschalten, Werkzeugausgabe vollständig |
| `stand-585` | Ausgangsrechnungen als PDF und E-Rechnung automatisch im eigenen Ordner und in Google Drive |
| `stand-586` | Kundenportal nur mit zweitem Nachweis, Sperre nach falschen Eingaben, Freigabe-Links ohne Namen |
| `stand-587` | Datenschutz-Auskunft vollständig, Löschung ohne Reste, Fristen für Arbeitszeiten, Posteingang und Datenschutz-Vorgänge |
| `stand-588` | Portal-Nachweis zusätzlich mit Namen, gegen Erraten der Hausnummer |
| `stand-589` | Datenschutztexte vervollständigt, Information für Mitarbeiter, Erinnerung an Löschfristen |
| `stand-590` | Rechtlich geprüft: WhatsApp und Anruf nur mit Einwilligung, Abmeldehinweis, Arbeitszeitgesetz, Batteriepfand |
| `stand-591` | Übersichtlicher: kurzes Menü mit Reitern, Startseite mit drei Blöcken, ein großer Knopf im Auftrag, Ansicht je Rolle |
| `stand-592` | Nur Test: Ziehen auf der Übersicht unabhängig von der Schriftgröße |
| `stand-593` | iPad-Cockpit: Menü gleitet, Bildschirm bleibt an, Frontkamera, Halle in voller Breite |
| `stand-594` | Kurze Wege: Kennzeichensuche, Lupe am Handy, „Muss heute“, Sprung zum fehlenden Feld |
| `stand-595` | Wächter mit Vorschlägen zum Antippen, Kontoauszüge als MT940, ZIP und PDF, Abgleich mit dem Kartenterminal |
| `stand-596` | Mit Karte kassieren: eigenes Handy als Terminal |
