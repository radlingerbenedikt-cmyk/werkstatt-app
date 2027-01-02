# Autonomer Entwicklungsmodus – Stand 095 (Teilumfang)

Ausgangsarchiv 088: 195/195 Node-Tests bestanden. Neue Migration 044, gemeinsames fahrzeugbezogenes Archiv mit Pflichtquelle, Eintrags-Historie, Suche, Audit-Insert und lesendem RLS-Zugriff. Keine Herstellerdaten enthalten.

| Schritt | Stand | Restumfang |
|---|---|---|
| 089 Drehmomente | Basis implementiert | Strukturierte Nm-/Winkel-Felder und Freigabeprüfung |
| 090 Diagnose | Basis implementiert | Strukturierte DTC-Datenbank und Import |
| 091 Reparatur | Basis implementiert | Lizenzierte Anleitungen, Dokumentanhänge |
| 092 Serviceinformationen | Basis implementiert | Externe Rückrufdaten und FIN-Abgleich |
| 093 Arbeitszeiten | Basis implementiert | Lizenzierte Vorgabezeiten, Angebotsintegration |
| 094 Wissen | Basis implementiert | Fahrzeugübergreifende Suche |
| 095 Qualität | Basis implementiert | Dokumentierte Prüferfreigabe und Quellenvalidierung |
| 096–105 Büro | Offen | Posteingang und Belegprozesse |
| Lager Pro | Zurückgestellt | Auf Nutzerwunsch |

203 Node-Tests bestanden. Produktionsbuild blockiert: Vite fehlt, Offline-npm-ci scheitert an fehlenden Cache-Paketen. SQL-Migration und Browser nicht ausgeführt. Keine Produktionsfreigabe. Die sechs Fachbereiche verwenden bewusst dieselbe Erfassungsmaske; sie sind keine vollständigen externen Datenbanken. Historie auf 200 geladene Einträge begrenzt. Gleichnamige Titel derselben Kategorie gelten als Revisionen. Keine automatische Quellenvalidierung.

## Stand 596 – Mit Karte kassieren: das eigene Handy als Terminal
- Knopf „Mit Karte kassieren“ an jeder offenen Rechnung (`src/KarteKassieren.jsx`): Betrag groß und zum Kopieren, in der Karten-App kassieren, zurück, „Ist bezahlt“. Gebucht wird der offene Betrag als Kartenzahlung, auf Wunsch mit Belegnummer.
- Lädt das Handy die App beim Wechseln neu, steht das Fenster an der Rechnung wieder da. Hat ein anderes Gerät inzwischen gebucht, wird nicht doppelt gebucht.
- Warum nicht automatisch: SumUp startet „Tap to Pay“ nur aus einer eigenen Handy-App heraus (SDK). Der ältere Weg über einen Link (Payment Switch) wird nicht mehr weiterentwickelt und nennt Tap to Pay nicht. Automatisch ginge es mit dem Gerät SumUp Solo (Cloud API).
- Keine Änderung an der Datenbank.

## Stand 595 – Wächter schlägt Arbeiten vor, Kontoauszüge, Kartenterminal
- **Plausi-Wächter zum Antippen** (`src/Waechter.jsx`, Regeln in `src/lib/waechter.js`): Passen Arbeiten oder Gebühren zu den Teilen und fehlen, stehen sie als Kacheln über den Positionen (Auftrag) und in der Rechnung. Antippen, „n übernehmen“. Nichts wird von allein eingetragen. „Passt so“ merkt sich das Gerät je Auftrag.
- Preise kommen aus dem Artikelstamm (`vk_preis`, auch Kundenpreise) oder vom Stundensatz. Ohne Eintrag im Stamm steht eine Stunde da, die man anpasst. Arbeitswerte vom Hersteller kennt die App nicht.
- Wird nach Stunden berechnet, schlägt er keinen Einbau vor. In der Rechnung bietet er an, was im Auftrag steht und fehlt, mit genau der fehlenden Menge.
- **Kontoauszüge:** zusätzlich MT940, ZIP mit vielen Auszügen, mehrere Dateien auf einmal und PDF (`src/lib/auszug.js`). MT940 und PDF werden gegen alten und neuen Kontostand nachgerechnet. Passt es nicht auf den Cent, wird nichts eingelesen.
- Umsätze mit gleichem Tag und Betrag aus einer anderen Datei werden ausgelassen und angezeigt, mit „Trotzdem einlesen“. Grund: Bankumsätze sind später nicht löschbar.
- **Kartenterminal, Abgleich** (`src/lib/kartenauszahlung.js`): Auszahlungen bekannter Anbieter werden erkannt und mit den Kartenzahlungen der letzten 10 Tage verglichen (Gebühr bis 3,5 %). Nach Bestätigung steht beides in der Notiz, gebucht wird nichts doppelt.
- Offen, braucht eine Entscheidung vom Chef: Betrag direkt ans Terminal schicken (hängt vom Gerät ab), Umsätze direkt von der Bank holen (Vertrag mit einem Kontoinformationsdienst), Barkasse (nur mit zertifizierter Kasse und TSE).
- Keine Änderung an der Datenbank.

## Stand 594 – Kurze Wege (Befunde vom 01.01.)
- **Kennzeichen wählt Kunde und Auto** (`src/KundeWahl.jsx`, `sucheKundenMitAuto`): neuer Auftrag, Rechnung, Reifenhotel, Leihwagen. Auch über die FIN. Wechselt der Kunde, bleibt kein fremdes Auto stehen.
- **Kunden & Fahrzeuge:** ein Suchfeld für alles (`sucheKundenListe`), die Eingabetaste öffnet den einzigen Treffer.
- **Handy:** Lupe oben auf jeder Seite (`SeitenLupe`, Ereignis `werkstatt-suche`), „Start“ entfällt dort, unten „Aufträge“ statt „Rechnungen“. Kontakt: Anrufen, WhatsApp und der Wunsch des Kunden, der Rest unter „Mehr“.
- **Heute zu tun:** „Muss heute“ offen, „Wenn Zeit ist“ zugeklappt mit Zahl (`heute` in `heuteZuTun.js`).
- **Check-in:** Fehlt eine Angabe, springt er in das Feld. Die Meldung verdeckt „Weiter“ nicht mehr.
- Bewusst nicht: Mahnungen gesammelt erstellen (jedes Schreiben soll jemand ansehen), „Alles geprüft“ in der Endkontrolle, „Vorgänge“ umbenennen (dort stehen auch Angebote, Rechnungen und Mahnungen).

## Stand 593 – iPad-Cockpit, Halle in voller Breite
- **iPad-Cockpit** (`src/Halter.jsx`, `src/lib/halter.js`, je Gerät gemerkt, ab 700 px): Schalter „iPad-Cockpit“ in der Halle und unten im Menü. Der Bildschirm bleibt an (Wake Lock, wird nach Wegschalten neu geholt; kann der Browser es nicht, steht das da). Die Übersichten laden jede Minute neu.
- **Menü als Schublade:** Lasche am Rand, gleitet von links oder rechts über die Seite. Schließt nach der Auswahl, beim Tippen daneben, mit Esc und mit Zurück.
- **Scanner:** Im Cockpit startet die Frontkamera, sonst die Rückkamera; umschaltbar und getrennt gemerkt. Gespiegelt wird nur die Anzeige, gelesen wird das echte Bild.
- **Halle:** ab 700 px volle Breite mit drei Spalten, das einzelne Auto ab 960 px in zwei. Am Handy stehen die Autos oben, der Bühnenplan klappt darunter auf.
- **Auto in der Halle:** Grün ist nur der nächste Schritt (erst Check-in, dann „Arbeit beginnen“). „Start“ der Uhr kommt erst danach, weil „Arbeit beginnen“ sie mitstartet.
- Installiert dreht sich die App jetzt auch quer (`orientation: any`).
- Grenze: Frontkamera und „Bildschirm bleibt an“ sind nachgestellt geprüft, nicht an einem echten iPad.

## Stand 592 – Browsertest zum Ziehen auf jedem Rechner gleich
- Nur ein Test: Beim Umbauen der Übersicht ist das Fenster hoch genug, damit die Seite während des Ziehens nicht rollt. Die App ist unverändert gegenüber 591.

## Stand 591 – Übersichtlicher: Menü, Startseite, Auftrag, Rollen
- **Menü** (`BEREICHE`, `menueFuer`, `reiterFuer` in `src/lib/menue.js`): fünf Bereiche mit 16 Punkten statt 42. Ein Punkt steht für mehrere verwandte Seiten, sie stehen oben als Reiter (`src/BereichsReiter.jsx`, ersetzt `VorgangsReiter`). Die Suche unter „Mehr“ findet weiter jede einzelne Seite.
- Das ausführliche Menü bleibt: Einstellungen → Menü → „Ausführlich“. Wer sein Menü schon selbst geordnet hat, behält es, bis er umstellt (`menueKurz`). Gespeichert als `ansicht` in `uebersicht.ordnung`, ohne neue Migration.
- **Startseite**: „Heute zu tun“, „Termine heute“, „Autos der Woche“. Zahlen liegen auf der zweiten Ansicht „Auswertung“. Die bisherige Seite gibt es als Vorlage „Alles auf einer Seite“. Selbst gebaute Übersichten ändern sich nicht. Ohne eigene Übersicht wird beim Umschalten nichts gespeichert.
- **Auftrag**: ein großer Knopf für den nächsten Schritt, daneben nur „Fertig & Rechnung erstellen“. Alles Seltene unter „Weitere Aktionen“.
- **Ansicht je Rolle** (`src/lib/rollen.js`): Chef, Annahme, Werkstatt, Büro. Automatisch aus den Rechten, in den Einstellungen wählbar. Ordnet nur um, gesperrt wird weiter allein über die Rechte in der Datenbank.

## Stand 590 – Rechtlich geprüft: Werbung, Arbeitszeit, Pfand
- WhatsApp-Erinnerungen und Reifenangebote per WhatsApp gehen nur noch mit Einwilligung (§ 7 Abs. 2 UWG). Anrufen lassen sich ohne Einwilligung nur noch Betriebe, keine Privatkunden.
- Fehler behoben: In WhatsApp-Erinnerungen fehlten Absender und Abmeldehinweis, im Reifenangebot der Abmeldehinweis.
- Beim Check-in, im Annahmeprotokoll und bei der Online-Terminanfrage steht neben der E-Mail-Adresse der Hinweis auf das Widerspruchsrecht (§ 7 Abs. 3 Nr. 4 UWG).
- Der Einwilligungstext nennt jetzt Erinnerungen, Angebote und Bewertungen. Schon erteilte Einwilligungen behalten ihren alten Wortlaut.
- Erinnerungstexte berichtigt: Die HU nimmt eine Prüforganisation ab, und das Wort „Garantie“ ist weg.
- Aktionspreise bei der Online-Buchung mit „inkl. MwSt.“. Hinweis, wenn der Online-Widerruf ausgeschaltet ist.
- Arbeitszeitkonto meldet mehr als 10 Stunden, zu kurze Pausen und weniger als 11 Stunden Ruhe (ArbZG).
- Fehler behoben: Wer in einem Suchfeld schnell tippte und sofort Pfeil und Enter drückte, konnte den falschen Kunden aus der alten Liste wählen.
- Rechnung erinnert bei verkaufter Starterbatterie ohne Einbau an 7,50 € Pfand (§ 19 BattDG).

## Stand 589 – Datenschutztexte vollständig, Information für Mitarbeiter
- Kundenhinweis: Widerspruchsrecht steht getrennt und umrandet (Art. 21 Abs. 4). Neu genannt sind Online-Speicher, Kalender, Messenger, IP-Adresse, Herkunft der Daten, Garantien für Dienste außerhalb der EU und alle Löschfristen.
- Fehler behoben: Stand eine Löschfrist auf „nie“, nannte der Hinweis trotzdem den Vorschlag, z. B. 3 Jahre.
- Neu unter Datenschutz → Impressum und Hinweise: Information für Mitarbeiter, auch als PDF mit Zeile für den Empfang.
- „Heute zu tun“ erinnert Chefs an Einträge über der Löschfrist. Gelöscht wird weiter nur nach Klick.
- Eine USt-IdNr. mit falscher Form wird beim Impressum gemeldet.
- Verzeichnis und Dienstleister um Messenger ergänzt. Alle Texte bleiben Vorlagen und brauchen eine rechtliche Prüfung.

## Stand 588 – Portal-Nachweis lässt sich nicht mehr erraten
- Selbst geprüft: Mit dem Link und der Postleitzahl des Orts ließ sich die Hausnummer in 28 von 40 Fällen durch Ausprobieren finden.
- Zur Anschrift gehört jetzt der Nachname oder Firmenname (Migration 120). Die Seite nennt ihn nirgends. Dieselbe Messung öffnet jetzt 0 von 40.
- Umlaute, Akzente, Vorname und „Familie“ stören nicht. Allerweltswörter wie „GmbH“ oder „Service“ reichen bei Firmen nicht.
- Zehn statt zwanzig falsche Eingaben in 30 Tagen machen den Link ungültig.
- Demo-Aufbau zusätzlich an Silvester, Neujahr, 29. Februar und an beiden Zeitumstellungen geprüft, ohne Fehler.

## Stand 587 – Datenschutz ohne Lücken: Auskunft, Löschung, Fristen
- Die Auskunft als PDF enthält jetzt alles Gespeicherte: auch Durchsichten, Fahrzeugschein, Angebote, Übergabe, Technik, Zahlungseingänge der Bank, interne Nachrichten zum Auftrag und frühere Anfragen. Vorher fielen verschachtelte Angaben im PDF still weg (Migration 119).
- Löschen erreicht auch den Namen bei der Fahrzeugübergabe, Fotos am Leihvertrag und Freitext im Widerruf.
- Neue Löschfristen: Arbeitszeiten und Abwesenheiten, Posteingang, erledigte Datenschutz-Vorgänge. Gelöscht wird nur auf Knopfdruck eines Chefs. Der Stand der Stundenkonten bleibt.
- Nummer und Notiz zu Nachweisen sehen nur noch der Mitarbeiter selbst und wer Einstellungen ändern darf.
- Verzeichnis der Verarbeitungen ergänzt: Arbeitszeit und Nachweise, Rechnungskopien im Online-Speicher, Kalender-Abgleich.
- Neuer Dauertest: Jedes Textfeld rund um einen Kunden bekommt eine Marke. Fehlt eines in der Auskunft oder bleibt nach Löschen und Fristen etwas Persönliches übrig, schlägt er an.

## Stand 586 – Kundenportal nur noch mit zweitem Nachweis
- Der Portal-Link allein zeigt nur noch Name und Telefon der Werkstatt. Erst mit Postleitzahl und Hausnummer oder den letzten vier Zeichen der Fahrgestellnummer öffnet sich das Portal (Migration 118).
- Nach dem Nachweis gibt es eine Sitzung: 12 Stunden, auf Wunsch des Kunden 30 Tage. „Abmelden“ beendet sie auch auf dem Server. Ein neuer oder widerrufener Link beendet alle Sitzungen sofort.
- Fünf falsche Eingaben: eine Stunde Pause und ein Eintrag im Sicherheitsprotokoll. Zwanzig in 30 Tagen: Der Link wird ungültig.
- Fehlen Anschrift und Fahrgestellnummer, steht das beim Portal-Link am Kunden und am Auftrag. Bis zum Nachtragen bleibt das Portal für diesen Kunden zu.
- Freigabe-Links nennen den Namen des Kunden nicht mehr. Das Foto ist nur zu sehen, solange der Link gilt. Im Widerrufsformular trägt der Kunde seinen Namen selbst ein.
- Mitarbeiter sehen das Portal über „Ansehen“ weiter ohne Nachweis.
- Reihenfolge beim Einspielen: Migration und App direkt nacheinander. Eine ältere App öffnet das Portal nach der Migration nicht mehr.

## Stand 585 – Ausgangsrechnungen automatisch im eigenen Ordner und in Google Drive
- Einstellungen → Datensicherung → „Ausgangsrechnungen automatisch ablegen“: am Computer in Chrome oder Edge einmal je einen Ordner wählen, einen auf dem Computer und einen im Google-Drive-Ordner. Das Programm „Google Drive für den Desktop“ lädt den zweiten von selbst hoch. In der App liegt dafür kein Google-Schlüssel.
- Jede festgeschriebene Rechnung und jedes Storno liegt danach als PDF (dasselbe Original wie im Archiv) und, wenn alle Angaben da sind, als E-Rechnung im XML-Format unter Jahr/Monat. Alte Rechnungen werden beim Einrichten nachgeholt.
- Abgeglichen wird nach dem Festschreiben, beim Öffnen der App und alle zehn Minuten. So kommen auch Rechnungen vom Handy an.
- Im Ordner wird nie überschrieben oder gelöscht. Fehlendes wird ergänzt, „Alles prüfen“ vergleicht jedes PDF mit dem Original und meldet Verändertes.
- Fehlt die Freigabe des Browsers oder ist der Ordner weg, steht das auf der Übersicht und bei den Rechnungen.
- Keine Datenbankänderung.

## Stand 584 – Etappe 2 gehärtet
- Arbeitszeitkonto rechnet in einem Rutsch: acht Mitarbeiter mit fünf Jahren Daten 0,04 statt 5 Sekunden. Ein Test vergleicht das Ergebnis mit der Rechnung Tag für Tag.
- Vergessenes Gehen vom Vortag blockiert den neuen Tag nicht mehr. Doppelt gesendetes Gehen bleibt auch dann ohne Folgen, wenn die Uhr am Gerät falsch geht.
- Arbeitszeit ein- und ausschalten darf auch in der Datenbank nur ein Chef.
- Ein wegen Mangel gesperrtes Gerät gibt nur frei, wer das Recht „Einstellungen“ hat. Einen Mangel melden kann weiter jeder.
- Werkzeugausgabe: Offene Ausgaben werden immer vollständig geladen, auch bei ausgeblendetem Werkzeug. Die Rückgabezeit kommt von der Datenbank.
- Alles in Migration 117, die live noch nicht eingespielt ist.

## Stand 583 – Etappe 2: Team und Pflichten
- Büro → Team → „Nicht da“: Chefs tragen ein, wer wann fehlt. Der Terminplan zeigt es allen in jeder Ansicht. Einen Grund gibt es in der Datenbank nicht einmal als Feld.
- Büro → Team → Arbeitszeit: am Anfang aus. Eingeschaltet stempelt jeder in der Stempeluhr Kommen, Gehen und Pause, auch ohne Netz. Sollstunden je Wochentag, Feiertage, Betriebsruhe und freie Tage zählen ohne Soll, Überstunden abbauen läuft übers Konto. Jeder sieht nur sein eigenes Konto, Chefs alle; das setzt die Datenbank durch.
- Büro → Nachweise: Geräteprüfungen mit Frist und Verlauf (ein Mangel sperrt das Gerät), Werkzeugausgabe, Unterweisungen mit Unterschrift, Nachweise der Mitarbeiter, Entsorgung und Kältemittel mit Jahressummen, Druck und Tabelle.
- Fällige Prüfungen und Nachweise stehen unter „Heute zu tun“. Bei Elektro- und Hybridautos zeigt der Auftrag, wer einen gültigen Hochvolt-Nachweis hat, sobald der Betrieb Nachweise pflegt.
- Gelöscht wird nichts: Falsches wird storniert. Unterschriebene Unterweisungen, Prüfungen und Entsorgungseinträge lassen sich nicht mehr ändern.
- Fristen und Pflichten legt der Betrieb fest. Die App schlägt Namen vor, aber keine gesetzlichen Abstände.
- Migration 117. Ohne sie zeigen Team und Nachweise einen Hinweis, alles andere bleibt wie bisher.

## Stand 582 – Check-in: „Weiter“ wartet auf die Kundensuche
- Während die App nach ähnlichen Kunden sucht, ist „Weiter“ gesperrt. Vorher ging ein schneller zweiter Tipp verloren.
- Der Zieh-Test prüft immer den gerade gebauten Stand und beantwortet die Endkontrolle.

## Stand 581 – Etappe 1: Terminerinnerung
- **Terminplan → Erinnern:** alle Termine bis zum nächsten Arbeitstag. WhatsApp, SMS, E-Mail oder Anruf mit fertigem Text, danach steht der Vermerk dabei. Wer keine Erinnerungen möchte, bleibt außen vor.
- **Von selbst per E-Mail:** abschaltbar, am Anfang aus. Braucht Migration 116, das eingerichtete Postfach und den Zeitplan (README). Doppelt verschickt wird nichts.

## Stand 580 – Etappe 1: Tagesabschluss
- **Neue Seite unter Büro:** was vor Feierabend noch offen ist, Rechnungen und Zahlungen von heute, fertige Autos und die nächsten Termine mit Teile-Ampel. Lässt sich drucken.
- Geld sieht nur, wer das Recht „Rechnungen“ hat. Fehlen Daten, steht das dabei. Es ist kein Kassenabschluss.

## Stand 579 – Etappe 1: Endkontrolle (Migration 116)
- **Vor „Fertig“** fragt die App die Endkontrolle ab: Drehmoment, Probefahrt, Serviceanzeige, Fehlerspeicher. Jeder Punkt ist „geprüft“ oder „entfällt“, nichts ist vorausgewählt. Das gilt im Auftrag, in der Halle (auch ohne Netz), beim Ziehen auf „Fertig“ und bei „Fertig & Rechnung erstellen“.
- **Wer und wann** schreibt der Server. Es steht danach im Auftrag.
- **Einstellungen → Werkstatt einrichten:** Liste ändern oder leeren. Leer heißt: keine Abfrage. Aufträge ohne Auto werden nicht gefragt.

## Stand 578 – Etappe 1: Schlüsselplatz
- **Fach im Auftrag:** Das Schlüsselfach gab es im Check-in, in der Halle, auf dem Etikett und im Protokoll. Jetzt lässt es sich auch im Auftrag eintragen und ändern.
- **Belegt?** Hängt dort schon ein anderer Schlüssel, steht das am Feld. Mit einem Tipp nimmst du das nächste freie Fach.
- **Halle:** Liste aller Schlüssel nach Fach. Abgerechnete Autos bleiben zwei Wochen stehen, solange keine Übergabe eingetragen ist.

## Stand 577 – Etappe 1: Teile-Ampel, doppelte Kunden im Check-in
- **Check-in:** Gibt es den neuen Kunden vielleicht schon (gleicher Name, Telefonnummer oder E-Mail), fragt die App nach. „Diesen nehmen“ legt nur das Auto neu an. Ohne Netz hält die Frage nicht auf.
- **Teile-Ampel:** Im Bühnenplan, in der Terminliste und auf der Übersicht steht am Termin, ob Teile fehlen (rot), unterwegs (gelb) oder da sind (grün). Grundlage ist derselbe Teilebedarf wie unter Bestellungen.
- **Heute zu tun:** meldet Termine bis zum nächsten Arbeitstag, für die noch Teile zu bestellen sind.
- **Ausbauplan** mit 30 Punkten in sechs Etappen steht im Nachtplan.

## Stand 576 – Testbericht: Verbesserungen
- **Schnell geändert, nichts verloren:** Wer Preis oder Menge ein zweites Mal ändert, während die erste Änderung noch speichert, behält die zweite. Neue Daten ersetzen nie, was gerade getippt wird, und „jemand anderes hat etwas geändert“ kommt nicht mehr durch die eigene Eingabe. Gilt im Auftrag, in der Rechnung, im Wareneingang und in den Textfeldern.
- **Rechnungsbetrag im Wareneingang:** Ein Betrag mit Komma ließ sich nicht speichern.
- **Pakete:** Zeilen mit „inkl.“ melden nicht mehr „Preis fehlt“.
- **Meldungen:** Klappt das Speichern im zweiten Anlauf, verschwindet die rote Meldung davor.
- **Handy:** „Wareneingang“ ist im Auftrag ein normaler Knopf und verdeckt keine Felder mehr.
- **Datensicherung:** Anleitung zum Üben und Zurückspielen in der App, zum Ausdrucken.

## Stand 575 – Testbericht: Fehler vor dem Start
- **Aktionstag:** Wer online zum Festpreis bucht, bekommt genau diesen Preis als Position in den Auftrag.
- **Doppeltes Auto, doppelter Kunde:** Vor dem Anlegen sieht die App nach. Beim Auto bietet sie den Halterwechsel an, beim Kunden den vorhandenen Eintrag (gleiche Nummer, E-Mail oder voller Name). Trotzdem neu anlegen geht weiterhin.
- **Ausland:** Kunden haben ein Land, die Postleitzahl wird je Land geprüft. Auf Rechnung und Mahnung steht das Land unter der Anschrift.
- **Zahlung:** Ein Datum in der Zukunft wird abgelehnt.
- **Datenschutzhinweis:** Der Fahrzeugschein wird auf dem Gerät gelesen und geht nicht an den KI-Dienst. Das steht jetzt überall gleich, und der KI-Dienst nimmt keine Fahrzeugscheine mehr an.
- **Rückfragen:** Platz schon belegt, Termin in der Vergangenheit, weniger Kilometer als am Fahrzeug.

## Stand 574 – Importe zählen nichts doppelt
- **Kontoauszug, Sammelbuchung:** Nennt die Bank bei den Einzelposten keinen Betrag, wurde für jeden Posten die volle Summe eingelesen. Einzelposten zählen jetzt nur, wenn alle einen Betrag haben und zusammen die Buchung ergeben. Sonst bleibt es eine Zeile „Sammelbuchung mit … Posten“. Läuft ein Posten andersherum als die Sammelbuchung, stimmt sein Vorzeichen.
- **Lieferschein auslesen:** Kam beim Übernehmen nur die Antwort nicht an, legte der zweite Versuch alle Positionen noch einmal an, und beim Buchen wäre der Bestand zu hoch gewesen. Jede Zeile hat jetzt vom Öffnen an ihre Kennung.

## Stand 573 – Zweiter Versuch legt nichts doppelt an
- Reißt das Netz ab, nachdem die Datenbank gespeichert hat, sieht das am Gerät wie ein Fehler aus. Wer dann noch einmal tippt, hatte den Eintrag doppelt. Jetzt vergibt das Formular die Kennung selbst und behält sie bis zum Erfolg (`src/useNeu.js`): Der zweite Versuch findet den Eintrag und übernimmt, was inzwischen berichtigt ist.
- Gilt für Kunde, Fahrzeug, Auftrag, Rechnung ohne Auftrag, Freigabe-Anfrage, Leihwagen-Reservierung, Ticket und Reifeneinlagerung. Zahlungen, Mahnungen und Lagerbuchungen schützt schon die Datenbank (086).

## Stand 572 – Veraltete Seiten überschreiben nichts
Alle Speicherstellen der App durchgesehen: Wo wird gespeichert, ohne zu prüfen, ob das Angezeigte noch stimmt?
- **km-Stand:** Ein alter Auftrag dreht den Tacho am Fahrzeug nicht mehr zurück. Steht am Fahrzeug genau der Wert, der gerade berichtigt wird, geht der richtige mit (`src/kmStand.js`). Der Check-in vergleicht mit dem Stand von jetzt, auch wenn er offline entstand.
- **Angebot:** Sagt der Kunde im Portal zu, während die Seite offen ist, setzt „Schon verschickt“ die Zusage nicht mehr zurück.
- **Terminplan und Bühnenplan:** Ziehen und „Rückgängig“ greifen nur, wenn der Termin noch dort liegt, wo er zu sehen war. Sonst kommt eine Meldung, und die Ansicht lädt neu.
- **Mahnung:** Vor dem Erstellen wird noch einmal nachgesehen: keine Mahnung für inzwischen Bezahltes, keine doppelte Stufe, kein alter Betrag.

## Stand 571 – Inventur und Abrechnen, wenn mehrere zugleich arbeiten
- **Lager, Bestand anpassen:** Die Differenz wird gegen den Bestand im Augenblick des Buchens gerechnet. Vorher galt der Stand vom Laden der Liste: War inzwischen etwas verbaut, stand danach ein falscher Bestand da. Gilt auch für inaktive Artikel, bei denen vorher mit 0 gerechnet wurde. Ein gezählter Bestand unter 0 wird abgelehnt.
- **Inventur, zweites Zählen:** Die Differenz galt weiter gegen den Bestand der ersten Zählung, dazwischen Verbautes wurde beim Buchen doppelt abgezogen. Jetzt zählt der Bestand beim zweiten Mal, und die App fragt nach, wenn er sich geändert hat.
- Wer das Recht „Lager“ nicht hat, sieht Bestand und Bewegungen, aber kein Formular, das die Datenbank ohnehin ablehnt.
- **Abrechnen:** Storniert ein Kollege den Auftrag, während hier noch eine Rückfrage offen ist, bleibt er storniert. Vorher wurde er wieder „fertig“ und bekam einen Entwurf.
- Wartet noch eine Anfrage auf Antwort, fragt die App vor dem Abrechnen nach: Nach dem Festschreiben kann der Kunde nicht mehr zusagen.

## Stand 570 – „Gelesen“ stimmt
- **Kundenportal:** Eine Nachricht gilt erst als gelesen, wenn der Verlauf beim Kunden wirklich im Bild ist. Vorher reichte es, dass die Seite offen war. Dafür holt die Seite den Verlauf sonst über `portal_nachrichten_stand` (115), das nichts vermerkt. Fehlt die Funktion, bleibt es beim alten Verhalten.
- Ungelesenes meldet der Knopf „Neue Nachricht“ jetzt schon beim Öffnen der Seite, nicht nur, solange sie offen ist.
- **Fehler behoben:** Dieser Knopf verschwand schon beim Drücken und sprang deshalb nie zur Nachricht.
- Liegt die Seite im Hintergrund, fragt sie nur noch jede Minute nach statt alle 15 Sekunden.

## Stand 569 – Google Kalender und Online-Buchung gehärtet
- **Rechenzeit:** Serien, die seit Jahren laufen, werden bis zum gezeigten Zeitraum nur gezählt (40 tägliche Serien seit 2012: 4,6 s → 0,4 s). Sonst bricht der Server den Abruf ab.
- **Robust:** Ein kaputter Eintrag oder ein halbes Emoji am Rand hält den Kalender nicht mehr auf. Bei mehr als 2000 Terminen fällt zuerst Vergangenes weg, nicht die Termine, die online sperren.
- **Sichtbar:** Lässt sich das Ergebnis nicht speichern, steht das am Kalender. Ein verspätetes Ergebnis zu einer inzwischen geänderten Adresse wird verworfen.
- **Offener Terminplan** holt alle zehn Minuten nach, solange er zu sehen ist.
- **Online-Buchung:** Die Prüfung beim Buchen rechnet nur noch den gewählten Tag statt aller Tage im Voraus (115 ergänzt, war noch nirgends eingespielt).

## Stand 568 – Seitenleiste schmal oder weg, Beträge bleiben stehen
- **Seitenleiste** (nur PC, ab 900 px): „Schmal“ zeigt nur Symbole und klappt unter der Maus oder per Tastatur über der Seite auf. „Ausblenden“ nimmt sie ganz weg, die Lasche „Menü“ am linken Rand holt sie zurück. Je Gerät gemerkt (`src/lib/leiste.js`, Breite in `--leiste`).
- **Beträge** (`src/BetragLeiste.jsx`): Netto, Steuer je Satz und Endbetrag stehen im Auftrag unten fest, gerechnet mit denselben Funktionen wie unter den Positionen. Antippen springt zu den Positionen.

## Stand 567 – Kundenportal in vier Ansichten, Google Kalender
- **Portal-Ansichten:** `firma.portal_stil` (klassisch, kacheln, schlicht, markant), eingestellt unter Einstellungen → Kunden und E-Mail (`src/PortalAussehen.jsx`). Der Inhalt ist derselbe, der Unterschied liegt fast nur im CSS (`.stil-…`). `portal_aussehen(token)` liefert nur die Ansicht. `?ansicht=kacheln` am Link probiert eine Ansicht aus.
- **Google Kalender:** `src/GoogleKalender.jsx`, Edge Function `kalender-abrufen`. Gelesen wird die „Privatadresse im iCal-Format“; der eigene Leser `ics.js` rechnet Serien aus. Die Adresse ist geheim: Sie liegt in `werkstatt_intern.kalender_quelle`, keine Funktion gibt sie an die App zurück, und der Server fragt nur `calendar.google.com` ab, ohne Umleitungen zu folgen.
- **Online-Buchung sperren:** `termin_frei` meldet 0, solange ein belegter Termin eines sperrenden Kalenders läuft. Aktionstage haben eigene Plätze und bleiben davon unberührt.
- **Migration 115** (nur Neues, mehrfach ausführbar). Ohne sie bleibt das Portal klassisch und der Terminplan ohne Google.

## Stand 566 – Lager, Online-Termin im Portal, enge Positionen
- **`/lager`** (`src/pages/Lager.jsx`, Filter in `src/lib/lager.js`): Bestand mit Platz, Zu- und Abgänge, Auswertung (Ladenhüter und Lagercontrolling, vorher unter Artikel). Artikel heißt jetzt „Artikel & Preise“. Im Menü sind „Lager“ und „Einkauf“ zwei Gruppen.
- **Terminauswahl** (`src/TerminWahl.jsx`): Tag und Uhrzeit antippen, gemeinsam für die Buchungsseite `#/termin` und das Kundenportal. Anfragen laufen unverändert über `termin_buchen` und `portal_termin_buchen`.
- **Positionen:** Überschriften stehen nur noch im Tabellenkopf (bleibt beim Blättern stehen), auch am Handy; dort liegen Kopf und Zahlen im selben Raster. „+ Altteil“ steht neben der Teilenummer.

## Stand 565 – Seitenleiste, Aufträge, kurzer Weg zur Rechnung
- **Seitenleiste** (`src/SeitenMenue.jsx`, Gruppen in `src/lib/menue.js`): Gruppe „Vorgänge“ mit Angeboten, Aufträgen, Rechnungen und Mahnwesen. Jede Gruppe klappt; gemerkt je Gerät (`werkstatt-menue-gruppen`), `zu: true` heißt anfangs zu. Die Gruppe der offenen Seite geht vorübergehend auf. Wer sein Menü selbst geordnet hat, behält seine Ordnung.
- **Auftragsliste:** ohne Suche und Filter in Abschnitten (`abschnitte()` in `src/lib/ablauf.js`), mit nächstem Schritt je Zeile. **Auftrag am PC:** Reiter wie am Handy, „Alles“ zeigt die ganze Seite, gemerkt je Gerät (`werkstatt-auftrag-alles`). Nebensachen stehen unter „Weitere Aktionen“.
- **Kurzer Weg** (`src/lib/abrechnen.js`, `rechnungAusAuftrag`): meldet fertig, hält die Uhr an und legt den Entwurf an, mit den bisherigen Rückfragen (Angebot offen, Teile nicht geliefert). Aufrufbar aus Check-in-Abschluss, Auftrag, Liste und Halle. Festgeschrieben wird dabei nie.
- **Netzausfall beim Nachladen:** `useLoad(…, { behalten: true })` lässt den letzten Stand stehen und zeigt die Meldung dazu; im Auftrag verschwand vorher die ganze Seite.

## Durchlauf 02 – Smart Office (Teilumfang 096–105)
- 096: bestehender Posteingang erweitert, keine zweite Belegablage.
- 097: regelbasierte Klassifizierung anhand Betreff/Dateiname, manuell bestätigbar.
- 098: vorhandener E-Rechnungs-/KI-Import unverändert; keine neue KI-Extraktion.
- 099: manuelle Abgleich-Arbeitsliste, kein automatischer Positionsabgleich.
- 100: Dublettenhinweis anhand vorhandener SHA256 in geladener Liste (max. 200, Statusfilter).
- 101: dokumentierte Freigabe/Ablehnung; keine Zahlungsausführung, keine getrennten Freigaberollen.
- 102: Fristenstatus und Erledigung, keine Hintergrundbenachrichtigung.
- 103: Vertragsvorgänge mit Notiz/Frist, keine Vertragsdateiverwaltung.
- 104: wiederkehrende Ausgaben und Jahreshochrechnung, keine Buchungserzeugung.
- 105: CSV-Arbeitsliste, kein DATEV- oder Steuerberater-Vollständigkeitsnachweis.
- Migration 045, lesendes RLS, RPC-Schreibzugriff, Audit. 210 Node-Tests bestanden. Build: vite fehlt. SQL/Browser nicht getestet. Keine Produktionsfreigabe. Liste maximal 500 Vorgänge. Offene Aufgaben aus 095 bleiben bestehen. Nächster Schritt: Integrationstests und offene Teilfunktionen, danach Workflow-Paket.

## Durchlauf 03 – Workflow (Teilumfang 106–115)
106: Auswahl und Filter für Prüfbereiche, vorhandener lokaler Regeleditor bleibt; kein grafischer Ablaufeditor.
107: Prüfung fehlender Termin-, Kundenwunsch- und Planzeitangaben.
108: vorhandene Fehlteileberechnung integriert, keine neue Lagerlogik.
109: offen, keine strukturierte Angebotsquelle angebunden.
110: Terminhinweise innerhalb 48 Stunden, kein Versand.
111: Abholhinweise ohne dokumentierte Nachricht, kein Versand.
112: überfällige positive offene Posten anhand Berliner Datum, kein Versand.
113: HU 30 Tage und dokumentierte Wartungsziele, jüngste geladene Revision je Fahrzeug/Arbeit; keine Live-Kilometer.
114: bestehende Aufgaben als Nachlaufhinweise, keine persistente Erledigung.
115: Übersicht, Filter, Prioritäten und fehlende Quellen; keine Ausführungshistorie.
217/217 Node-Tests (7 neu), keine Migration. Build weiterhin vite fehlt; Browser/DB nicht geprüft. Abfragen begrenzt, auch ältere Offline-Daten können fehlen. Nächster Schritt: offene Teilfunktionen und KI-Assistenz 116–125.

## Durchlauf 04 – Assistenz Pro (Teilumfang 116–125)
116: lokale Textnavigation mit fester Befehlsliste; bestehender lesender Chat bleibt.
117: offen, keine neue Sprachsteuerung.
118–119: unverbindliche manuelle Netto-/Bruttokalkulation mit Materialaufschlag und Szenariopuffer, keine Angebotserstellung oder KI-Schätzung.
120: Diagnosevorbereitung als Checkliste, keine Ursachenanalyse.
121: offen, keine Bilderkennung.
122: drei editierbare Nachrichtenvorlagen, kein Versand.
123: regelbasierter Vergleich erfasster Stundenrate mit Zielwert, keine KI.
124: manuelles Drei-Monats-Mittel und beobachtete Spanne, keine statistische Prognose.
125: robuste lokale Suche im vorhandenen fahrzeugspezifischen Technikarchiv; keine neue Wissensdatenbank.
217 Basistests und 225 Tests nach Erweiterung bestanden. Build scheitert an fehlendem Vite. Keine Browser-/DB-Prüfung, keine Migration, keine Produktionsfreigabe. Eingaben temporär, 19 % USt fest für Standardszenario. Nächster Schritt: Build/Integration und offene Teilfunktionen, danach Finanzplanung 126–135.

## Durchlauf 05 – Finance Pro (126–135, Szenariobasis)
- 126: 12-Monats-Zahlungsszenario mit Mindestreserve; kein automatischer rollierender Datenimport.
- 127–128: manuelle Fixkostenkategorien und Einsparungsszenario, keine Ist-Beleganalyse.
- 129: vorhandene Steuer-/Rücklagenplanung unverändert, keine neue Steuerlogik.
- 130–131: kalkulatorischer Unternehmerlohn, Zielüberschuss und erforderlicher Stundensatz.
- 132–133: Annuitätenkredit und nominaler Leasing-/Kaufvergleich ohne Steuern/Gebühren.
- 134: frei gewählte Ertragsmultiplikatoren, keine Marktwertermittlung.
- 135: Vermögenspfad nominal/real, konstante Rendite, keine Steuern/Gebühren.
225 Basistests, 234 Tests nach Erweiterung bestanden. Keine Migration. Manuelle temporäre Eingaben; keine Buchungen. Build: vite fehlt. Browser/DB ungeprüft. Offene Aufgaben aus früheren Durchläufen bleiben offen. Nächster Schritt: Build/Integration und CRM 136–145.

## Durchlauf 06 – CRM Pro (136–145, Teilumfang)
- 136–137: Rechnungsbasierte Segmente über vorhandene Nachkalkulation, einstellbare Inaktivität; keine Kontaktfreigabe.
- 138: Empfehlungsprämien-Kalkulation, kein Empfehlungsregister.
- 139: Gutscheinverwaltung offen.
- 140: vorhandene saisonale Kampagnen erhalten.
- 141/143: Servicepaket- und Rabattkalkulation, keine gespeicherten Pakete oder dynamischen Preisänderungen.
- 142: Abo-Szenario, keine Verträge oder Abbuchungen.
- 144: bestehende Bewertungsanfragen erhalten; keine Google-API.
- 145: manuelle Kampagnen-ROI-Kalkulation.
234 Basistests, 242 Node-Tests nach Erweiterung bestanden. Keine Migration. Build scheitert an fehlendem Vite; Browser/DB ungeprüft. Abfragegrenze 1000, Anzeige 50 je Segment. Keine Produktionsfreigabe. Nächster Schritt: Build/Integration und Werkstattsteuerung 146–155; offene Teilfunktionen bleiben offen.

## Durchlauf 07 – Performance Pro (146–155, Teilumfang)
- 146: Leitstand-Momentaufnahme mit laufenden Uhren; keine Live-Telemetrie.
- 147–149: manuelle Kapazitäts-, Erfassungslücken- und Engpassrechnung; keine gemessene Bühnenbelegung oder Leerlaufzeit.
- 150–151: unverbindliche Prüfreihenfolge und Soll-Ist-Abweichung offener Aufträge.
- 152–154: manuelle Nacharbeitskosten, Werkzeugamortisation und Personalbedarf.
- 155: statisches Kapazitätsszenario; digitaler Zwilling offen.
242 Basistests; 250 Tests nach Erweiterung. Keine Migration, keine dauerhafte Speicherung. Build wegen fehlendem Vite blockiert, Browser/DB ungeprüft. Nächster Schritt: Stabilisierung und Kooperation 156–165. Frühere offene Punkte bleiben offen.

## Durchlauf 08 – Cooperation Pro (156–165, Teilumfang)
- 156/158–160: lokaler Standortplan mit manuellen Terminen, Ressourcenkennungen und Überschneidungsprüfung; keine verbindliche Buchung oder Synchronisation.
- 157/163/164: Übergabe- und Abstimmungstermine; keine Auftragsübertragung, Übergabeprotokolle oder Nachrichten.
- 161: centgerundete manuelle Kostenaufteilung; 162: bestehende Pauschalenvorschau erhalten, keine Rechnung.
- 165: explizite Feldliste für manuell zu prüfenden JSON-Entwurf; Freitext kann vertrauliche Daten enthalten, keine gesicherte Schnittstelle.
250 Basistests, 258 Tests nach Erweiterung bestanden. Keine Migration. Maximal 200 temporäre Einträge, keine Speicherung, keine automatische Übertragung. Zeiten als lokale Berliner Planzeiten, keine DST-Prüfung. Build scheitert an fehlendem Vite. Browser/DB ungeprüft. Nächster Schritt: Stabilisierung, persistente eigene Planung und Mobile Pro 166–175. Frühere offene Punkte bleiben offen.

## 166–175 Mobile Pro (Basis)
166 Touch-Raster und Safe Area; 167 Mobil-Cockpit mit Schnelllinks; 168 bestehende Offline-Warteschlange unverändert, Erweiterung offen; 169 bestehende Push-Einstellungen verlinkt, Versand ungeprüft; 170 interne Fahrzeug-QR-Codes und authentifizierte Suche im eigenen Projekt, öffnet Kundenakte; 171 Scanner-Ressourcenfreigabe verbessert, Dokument-OCR nicht erweitert; 172 bestehende Unterschrift unverändert; 173 bestehende Hallen-Zeiterfassung verlinkt; 174 privater ICS-Einzelexport für maximal 30 kommende Termine, keine Synchronisierung; 175 Manifest-Shortcuts, keine Siri-Anbindung. QR enthält interne UUID, kein Zugriffstoken. Keine Migration. 266 Node-Tests bestanden, Build scheitert an fehlendem Vite, Browser/DB/iPhone ungeprüft.

## 185 Basis – Produktionsvorbereitung
176 Konfigurationscheck in Einstellungen; 177 Rollenabnahme offen; 178 bestehende Sicherung erhalten; 179 Restore-Anleitung, keine Ausführung; 180 bestehender CSV-Import, kein Centro-Testexport; 181 Performance-Messung offen; 182 CI-Audit ergänzt, nicht ausgeführt; 183 Freigabeprotokoll aktualisiert, keine GoBD-Abnahme; 184 Release-Skript und drei Unit-Tests, keine E2E; 185 Installationsfreigabe blockiert. 269 Node-Tests bestanden, Build fehlt. Keine Migration.

## 195 Basis – Kommunikation
186 Telefonassistent offen; 187 manuelle Gesprächsnotizen; 188 Kundenanfrage als Office-Aufgabe; 189 WhatsApp offen; 190 statische Antwortentwürfe; 191 Rückruf mit Pflichtfrist; 192 QR-Empfang offen; 193 interner Empfangsvermerk (kein Self-Check-in); 194 Schlüsselübergabevermerk (kein Tresor); 195 Kommunikationsleitstand, maximal 500 geladene Office-Vorgänge, 20 in Kurzliste. Keine automatische Übertragung, keine Aufzeichnung. Bestehende Office-RPC und Audit-Trigger wiederverwendet. Migration 046 nicht gegen Datenbank ausgeführt. 276 Node-Tests bestanden; Build blockiert (vite fehlt). Browser ungeprüft. Keine Freigabe.

## 205 Basis – Smart Pricing Pro
196–198: manuelle Preis-, DB- und Mindestpreisrechnung; 199: Auslastung als Mengenannahme, keine dynamische Preisänderung; 200: Materialaufschlag im Szenario, keine Stammdatenänderung; 201: manueller Kundenrabatt, keine Kundenpreisprofile; 202: saisonale Preisfaktoren; 203: Rabattgrenze; 204: manuelle Angebotsquote ohne Datenbankabfrage; 205: Vergleich von vier Preisfaktoren bei konstanter Nachfrage. Keine Speicherung, keine Migration. 276 Basistests und 284 Tests nach Erweiterung bestanden. Build blockiert (vite fehlt), Browser/DB ungeprüft. Keine Freigabe. Nächster Schritt: Predictive Maintenance Pro und Stabilisierung.

## Version 215 Basis – Predictive Maintenance Pro
Manuelle Fahrzeug-Szenarien in der Kundenakte: Kilometertrend und Zieltermin, linearer Bremsbelag-/Reifenverschleiß, CCA-Verhältnis und Lebenszykluskosten. Keine Sicherheitsfreigabe, keine Herstellerdaten, keine Speicherung oder automatische Wartungsplanung. Reparaturkostenhistorie und Risikoprofil offen. Bestehende Wartungsintervalle unverändert. 292 Node-Tests bestanden (8 neu); Build blockiert: vite fehlt. Browser und Datenbank nicht getestet; keine Migration, keine Produktionsfreigabe.

### Version 225 Basis – Supplier Intelligence Pro
Lieferantenseite erweitert um manuellen Vergleich dreier gleich großer Angebote, Nettowarenwert, Versand, Sofortrabatt, Skonto, erwarteten Bonus, Retourenzusatzkosten, effektive Stückkosten, Lieferzeitstatistik und Einkaufsvolumenkonzentration (HHI). Keine Speicherung, automatische Bestellung, tatsächliche Lieferantenbewertung oder historische Datenanbindung. Keine Migration. 300/300 Node-Tests bestanden (8 neu); Produktionsbuild blockiert: vite not found. Browser und Datenbank nicht getestet. Lagerverwaltung bleibt zurückgestellt.

## 235 Basis – Human Resources Pro
Manuelle Personalkosten-, Kapazitäts-, Wochenstunden- und Weiterbildungsbudget-Szenarien im Unternehmer-Cockpit. Keine Speicherung, Mitarbeiterstammdaten, Qualifikationsverwaltung, Lohnabrechnung oder verbindliche Zeitkonten. 309 Node-Tests bestanden; Build wegen fehlendem Vite blockiert; keine Browser-/DB-Abnahme, keine Migration.

### Version 245 Basis – Fleet Management Pro
Manuelle Flottenszenarien im Unternehmer-Cockpit: Kauf/Leasing, Kosten je km, Fahrzeugtage, Servicepauschalen und kilometerbasierte Wartungsplanung. Keine Speicherung, Vertragsverwaltung, Firmenkunden-Zuordnung oder automatische Ersatzplanung. 317 Node-Tests bestanden (8 neu); Build blockiert: vite not found. Keine Migration, keine Produktionsfreigabe.

### Version 255 Basis – Smart Workshop & IoT
Manuelle Betriebsmittelliste (bis 100 Einträge) mit Prüfterminen und Fälligkeitsstatus, Energie- und Zählerkosten, Druckluft-Einsparszenario und potenziell entgangener Arbeitsumsatz im Unternehmer-Cockpit. Keine Speicherung, Sensorik, automatische Prüfintervalle oder Betriebsfreigabe. 326/326 Node-Tests bestanden (9 neu); Build blockiert: vite not found. Browser und DB ungeprüft; keine Migration oder Produktionsfreigabe.

## Version 265 – Quality & Compliance Basis
Migration 047 erweitert die auditierte Office-Maßnahmenliste um acht Qualitätskategorien. Smart Office zeigt offene, fällige, fristlose und erledigte Maßnahmen sowie Erfassungshilfen. Maximal 500 geladene Vorgänge, keine vollständigen Fachregister, keine rechtliche Fristautomatik oder Zertifizierung. 333 Node-Tests bestanden; Vite fehlt, Build und Browser-/DB-Integration nicht verifiziert.

## Version 275 Basis – Entrepreneur Life Pro
Private, nicht persistierte Szenarien: FIRE-Ziel und reale Vermögensprojektion, Immobilien-Cashflow, Arbeitszeitbedarf und Ausstiegsreichweite. Keine automatische Übernahme betrieblicher Daten, keine Steuer-/Rentenberechnung oder Anlageberatung. 341 Node-Tests bestanden; Produktionsbuild mangels Vite nicht ausführbar, Browser und DB ungeprüft. Keine Migration.

## Version 285 – Master Cockpit (Basis)

Regelbasierte Übersicht aus bestehendem cockpit_monate-RPC und ausgewählter Leitstand-Woche. Drei gleichgewichtete, gedeckelte Zielquoten; Index nur bei vollständigen Kennzahlen. Priorisierte Hinweise und kopierbarer Briefingtext auf Abruf. Keine Hintergrundaktionen, keine neue Migration. 349 Node-Tests bestanden (8 neu); Build nicht ausführbar: vite fehlt. Browser und Datenbank nicht getestet. Konsolidierung und offene Funktionen bleiben erforderlich.


## 295 – Technische Konsolidierung
Statischer Preflight: 207 JS/JSX-Dateien, 668 erkannte relative Importreferenzen, 47 Migrationen, keine fehlenden Ziele oder Lockfile-Abweichungen. Regex-Prüfung, kein JSX-Parser und keine SQL-Ausführung. 350 Node-Tests bestanden. Release-Check meldet alle fehlgeschlagenen Stufen; Demo-Packaging nutzt Node statt GNU base64 und ausschließlich lokales Vite. npm ci offline scheitert an fehlendem yargs-parser im Cache; Online-Versuch im Zeitlimit nicht abgeschlossen. Beide Builds blockiert, kein Browser-/DB-Test, keine Produktionsfreigabe.

### 305 – Unified Design System
Gemeinsame Abstands- und Touch-Tokens, responsive Karten/KPI/Formulare, mobile Bereichssuche, präzise Navigationserkennung, Tastatur-Sprunglink, Statusrollen und validierte Theme-Wahl. Bestehende Farben, Routen und Datenbank bleiben erhalten. 353 Node-Tests bestanden; Preflight: 208 Dateien, 670 Importreferenzen, 47 Migrationen, keine Fehler. Build weiterhin blockiert (vite fehlt); keine visuelle Browserabnahme oder vollständige Barrierefreiheitsprüfung. Keine Produktionsfreigabe.

### Version 315 – Planungsarchiv
Migration 048: append-only betriebliche Momentaufnahmen über RPC, RLS-Lesezugriff für authenticated, Audit-Trigger. Energie, Betriebsmittel und Fuhrparkszenarien explizit speicherbar; Archiv zeigt neueste 100 als JSON. Kein Wiederladen in Formulare, keine Fahrzeugakten oder Ziel-/Maßnahmen-UI, keine privaten Szenarien vorgesehen. Kategorien allein verhindern keine sensiblen Freitextdaten. 359 Node-Tests bestanden, Preflight 48 Migrationen, 210 Dateien, 677 Importe ohne Fehler. Build weiterhin vite not found; SQL/RLS und Browser nicht ausgeführt. Keine Freigabe.

## 325 – Connected Business
Archivsuche nach Titel und Art; explizite Wiederherstellung für Energie, Betriebsmittel und Fuhrpark mit Feldvalidierung und Bestätigung. Archiv bleibt unverändert. Neueste 100 je Art; keine globale Suche, keine neuen Kunden-/Auftrags-/Zahlungsverknüpfungen. 368 Node-Tests bestanden, Preflight 211 Dateien / 680 Importe / 48 Migrationen ohne Fehler. Build weiterhin blockiert (Vite fehlt); Browser und SQL nicht getestet.

### 335 – Workflow-Prüflauf
Bestehendes Workflow-Cockpit um deduplizierte priorisierte Prüfliste, sitzungsbezogene Prüfmarkierungen mit Inhaltsvergleich, Offenfilter und JSON-Export erweitert. Keine dauerhafte Ausführung, Hintergrundjobs, Nachrichten oder Wiederholungslogik. Export kann Kundendaten enthalten und ist geschützt aufzubewahren. 375 Node-Tests bestanden; Build blockiert (vite fehlt); Browser/SQL nicht geprüft. Keine Migration.

### 345 – Mobile & Offline
FIFO-Vorrang für vorhandene Warteschlange, unbekannte Aktion abweisen, Warteschlangenalter und zugängliche Statusleiste, Push-Ziel auf interne Hash-Routen und Installationspfad begrenzt, Cache v4. 379 Node-Tests; Preflight ohne Fehler. Build mangels Vite blockiert. Keine garantierte Exactly-once-Synchronisation, keine neue Offline-Auftragserfassung, keine browserübergreifende Konfliktauflösung oder Geräteabnahme. Lokale Daten bleiben sensibel; Nutzer-/Projektisolation der Warteschlange noch offen.

### 355 – Offline-Datenisolation
Neue Warteschlangeneinträge und Anzeige-Caches werden nach Projekt-URL und Benutzer-ID getrennt. Unzugeordnete Altjobs bleiben erhalten, werden aber nicht angezeigt oder automatisch übertragen; vor Upgrade Altwarteschlange im alten System abarbeiten. Alte Cache-Daten bleiben physisch vorhanden. Keine Verschlüsselung oder sichere Löschung; laufende Netzwerkrequests können beim Sitzungswechsel nicht garantiert abgebrochen werden. Browser-, Auth- und Datenbankintegration sowie weitere lokale Speicherbereiche müssen geprüft werden. Keine Produktionsfreigabe.

### Stand 365 – GoBD-Konsolidierung
PDF-Archivmetadaten werden nicht mehr als Integritätsnachweis angezeigt. Rechnungsdetails bieten eine explizite lesende SHA-256-Originalprüfung. Fehlerhafte Metadaten verhindern den Abruf. VERFAHRENSDOKUMENTATION.md ist ein betriebsbezogen zu ergänzender Arbeitsentwurf. 385 Node-Tests bestanden; Preflight ohne Fehler, 48 Migrationen unverändert. Vite fehlt; Build, SQL- und Browserabnahme sowie DATEV-Testimport offen. Keine GoBD-Bescheinigung oder Produktionsfreigabe.

## Stand 375 – Modulübergreifende Regression
Fünf neue Tests für Rechnungsdaten, XRechnung und Portalrestbetrag; 390/390 Node-Tests bestanden. Festgeschriebene Rechnungen greifen bei fehlenden Snapshots nicht mehr auf aktuelle Stammdaten zurück. Keine SQL-/Browserintegration oder XRechnung-Schemavalidierung. Preflight fehlerfrei; Build blockiert (vite fehlt).

## Stand 385 – Release-Kandidat
Installationsanleitung INSTALLATION.md, formale Produktionskonfigurationsprüfung im Vite-Build, sechs neue Tests. CI-Build nutzt Platzhalter und darf nicht produktiv deployt werden. Keine Produktionsfreigabe.

## Stand 395 – Build-Diagnose
Node 22 als Mindestversion deklariert; neuer Befehl npm run check:build. 399 Node-Tests bestanden, Preflight ohne Fehler. Registry-DNS nicht verfügbar, 123 nicht-optionale Pakete fehlen, Vite fehlt. Produktions- und Demo-Build fehlgeschlagen; keine Freigabe.

### Version 405 – Demo-Artefaktprüfung
Automatische Prüfung des relativen Einstiegsskripts, verlinkter Assets, PWA-Dateien und gzip/Base64-PGlite-Ressource nach Demo-Build. Vier synthetische Regressionstests; 403 Node-Tests bestanden. Preflight ohne Fehler. Demo-Build weiterhin durch fehlendes Vite blockiert; keine Browserabnahme.

### 415 – Datenbank-Testvorbereitung
`supabase/test_048.sql` prüft RLS, Rollenrechte, RPC-Speicherung und ungültige Planungsdaten innerhalb einer zurückgerollten Transaktion. `scripts/db-test.mjs` verlangt explizite Bestätigung und einen Testdatenbanknamen. Nur auf einer isolierten, vollständig migrierten Supabase-Testinstanz ausführen; Namensprüfung beweist keine Isolation. PGHOST, PGUSER, PGDATABASE (z.B. werkstatt_test), WERKSTATT_TEST_DB_CONFIRM=ISOLATED_TEST_ONLY setzen, Zugangsdaten sicher über PostgreSQL-Konfiguration bereitstellen, dann `node scripts/db-test.mjs`. 407 Node-Tests bestanden, Preflight ohne Fehler. SQL-Ausführung blockiert: psql ENOENT. Keine Migration geändert, keine Datenbankabnahme; Fremdschlüssel, Indizes und Demo-Konsistenz nicht vollständig geprüft.

## Stand 417 – Sicherheitsupdates und echte Datenbanktests
- Build läuft jetzt (GitHub Actions, Node 22). pdf.js 6.5, React Router 7.18, Vite 8; `npm audit`: 0 Schwachstellen. ZUGFeRD-Import an die neue pdf.js-Anhang-API angepasst.
- Neu: `tests/datenbank.test.js` führt **alle Migrationen und alle `supabase/test*.sql`** in PGlite (PostgreSQL 19 als WebAssembly) mit nachgebildeten Supabase-Rollen und -Standardrechten aus, jede Testdatei auf frischer Datenbank. Ein kleiner psql-Ersatz (`scripts/pglite-db.mjs`) versteht `\gset` und `:'var'`, damit läuft auch der Ablauf-/Manipulationstest `test.sql`. Zusätzlich: lückenlose Nummerierung und zweimalige Ausführbarkeit der Migrationen 003–050.
- Dabei gefunden und behoben:
  - **API-Schutz (Migration 050):** Supabase öffnet neue Objekte in `public` standardmäßig für `anon`. Nach 017 waren dadurch u. a. `bonus_buchen`, `bonus_teilnahme`, `bonus_stand`, `office_erfassen`, `office_status`, `planung_speichern`, `uebergabe_erfassen` ohne Anmeldung aufrufbar und die View `v_lagercontrolling` ohne Anmeldung lesbar. 050 setzt eine feste Liste öffentlicher RPCs (Portal, Freigabe, Online-Termin), entzieht `anon` alle Tabellen/Views und ändert die Standardrechte, sodass künftige Objekte nicht mehr automatisch offen sind. `test_050.sql` prüft das.
  - **Migration 049:** Formatmuster `FM999990.###` ist in PostgreSQL ungültig (Meldung „Nur noch 4### übrig“, Nachkommastellen gerundet). Ersetzt durch `trim_scale`. Bestehende Installationen: 049 erneut ausführen (idempotent).
- Grenzen: PGlite ist kein vollständiges Supabase (kein Auth, kein PostgREST, Storage nur als Attrappe, kein `auth.uid()`). Abnahme auf einem echten Supabase-Testprojekt bleibt nötig.

## Stand 418 – Browsertest und XRechnung-Validierung in CI
- **Browsertest (Playwright, `npm run test:e2e`)**: baut den Musterbetrieb frisch auf, öffnet alle 29 Seiten, vier Detailseiten per Klick und einen ungültigen Link. Jede Konsolenfehlermeldung oder Fehleranzeige lässt den Test scheitern. Dabei gefunden: doppelter React-Key in der Auftragsdetailseite (Übergabe/Zustandscheck), technische Meldung „JSON object requested …“ bei nicht vorhandenen Einträgen → jetzt „Nicht gefunden …“.
- **XRechnung**: `scripts/xrechnung-beispiele.mjs` erzeugt 6 typische Rechnungen über Datenbank und Generator, der CI-Job prüft sie mit dem offiziellen **KoSIT-Validator 1.6.3 / XRechnung 3.0.2** (Konfiguration 2026-08-31). Dabei gefunden: Kleinunternehmer-Rechnungen ohne USt-IdNr. und Handelsregister wurden abgelehnt (BR-CO-26) → Steuernummer wird dann als Verkäuferkennung (BT-29) ausgegeben.
- `test.sql` prüft Hash-Kette, lückenlose Kettennummern und eindeutige Rechnungsnummern jetzt als echte Assertions (Gegenprobe: Manipulation wird erkannt).
- GitHub Actions auf aktuelle Versionen (checkout/setup-node/setup-java v5, upload-artifact v7).
- Offen: ZUGFeRD/Factur-X-PDF (PDF/A-3 mit eingebetteter XML) wird nicht erzeugt, nur reine XRechnung-XML; Supabase-Abnahme (Auth, PostgREST, Storage, Edge Functions) weiterhin auf echtem Testprojekt nötig.

## Stand 419 – Edge Functions abgesichert
- **Kritisch, behoben:** Supabase lässt mit `verify_jwt` auch den öffentlichen anon-Schlüssel (steht im Frontend) durch. `mail-senden` war dadurch ein offenes Mail-Relais über das Firmenpostfach (beliebige Empfänger, Texte und Anhänge); `lieferschein-lesen` erlaubte Fremdnutzung des Anthropic-Guthabens; `push-senden` und `postfach-abrufen` waren ebenfalls offen.
- Neu: `supabase/functions/_shared/zugriff.js` (getestet) + `zugriff-deno.ts`. Erlaubt nur echte Benutzer-Tokens (`auth.getUser`), bei `postfach-abrufen`/`push-senden` zusätzlich den Service-Schlüssel (Cron/Webhook), Vergleich in konstanter Zeit.
- CI: `deno check` für alle Edge Functions (vorher nie typgeprüft).
- Betrieb: Funktionen neu bereitstellen, Cron/Webhook mit Service-Schlüssel (README).
- **Gefunden durch `deno check`:** `lieferschein-lesen` deklarierte `text` zweimal im selben Block – ein Syntaxfehler, die Funktion konnte gar nicht starten (KI-Auslesen von Lieferscheinen, Diktat, Check-in-Fotos, HU-Sammelrechnungen). Behoben. `datensicherung`: JSDoc-Typen ergänzt. Alle Edge Functions sind jetzt typgeprüft (`DENO_NO_PACKAGE_JSON=1 deno check supabase/functions/*/index.ts`), Zugriffsprüfung lokal mit `deno run` gegengetestet (ohne Token/anon → 401, Service-Schlüssel nur bei Cron-/Webhook-Funktionen).
- **Warnung bei offener Registrierung:** Alle Rechte hängen an `authenticated`. Die App liest jetzt nach dem Login `/auth/v1/settings` und zeigt oben eine rote Warnung, wenn Selbstregistrierung oder anonyme Anmeldung eingeschaltet ist (`src/lib/sicherheitscheck.js`, getestet; Anzeige gegen simuliertes Supabase geprüft). Nicht erreichbar → keine Warnung, aber auch keine Entwarnung.

## Stand 420 – Offline-Wiederholung der Zeiterfassung
- Geprüft: Offline-Aktionen Foto, Notiz, Status und Check-in sind gegen erneutes Senden gesichert (feste IDs bzw. Vorher-Prüfung).
- **Behoben (Migration 051):** Gingen die Antworten auf `zeit_start`/`zeit_stopp` verloren, legte die Wiederholung einen zweiten Zeitblock mit gleicher Startzeit an → Arbeitszeit doppelt. Start mit identischer Gerätezeit gilt jetzt als derselbe Block. `test_051.sql` deckt den Fall ab (vorher rot, jetzt grün).

## Stand 421 – Härtung: Exporte, geteilte Geräte, öffentliche Links
- **CSV-Injection:** Der Rechnungsexport (Einstellungen) entschärft jetzt Texte, die mit `= + - @` beginnen (`csvExport` in `src/lib/csv.js`, getestet). DATEV-Dateien bleiben bewusst unverändert (Formatvorgabe).
- **Geteiltes Tablet:** Beim Abmelden werden die zwischengespeicherten Anzeigedaten des Benutzers und der Assistenten-Chatverlauf (enthielt Kundennamen/offene Posten, ohne Benutzerbezug gespeichert) vom Gerät gelöscht. Die Offline-Warteschlange mit ungesendeten Änderungen bleibt erhalten.
- **Migration 052:** `freigabe_frage` prüft jetzt das Ablaufdatum des Freigabe-Links. `test_052.sql` spielt Freigabe-Links als Rolle `anon` durch (kein Tabellenzugriff, fremder/abgelaufener Token, doppelte Entscheidung); Gegenprobe ohne 052 ist rot.
- Edge Functions: `@supabase/supabase-js` auf 2.120.0 festgelegt. Dependabot für npm (wöchentlich) und GitHub Actions (monatlich).
- Geprüft und in Ordnung: keine `innerHTML`-Stellen; öffentliche RPCs (Portal, Online-Termin) mit Token-Prüfung, Ratenbegrenzung und Spam-Falle.

## Stand 422 – Sicherheits-Header
- Neues Vite-Plugin `scripts/sicherheitsheader.mjs` schreibt `dist/_headers` (Netlify/Cloudflare Pages): CSP mit `connect-src` nur zur konfigurierten Supabase-Adresse, Inline-Skript per SHA-256, `frame-ancestors 'none'` + `X-Frame-Options: DENY` (Clickjacking, z. B. Freigabeseite), `nosniff`, `Referrer-Policy`, `Permissions-Policy` (Kamera/Mikrofon nur eigene Seite), kein Cache für `sw.js`/`index.html`.
- pdf.js läuft mit `isEvalSupported: false` (kein `eval` nötig).
- Browsertest läuft jetzt über `scripts/statisch-server.mjs` **mit** diesen Headern; Gegenprobe (CSP ohne `wasm-unsafe-eval`) schlägt fehl wie erwartet. Produktionsbuild zusätzlich gegen simuliertes Supabase unter CSP geprüft: keine Verstöße.
- Grenze: Kamera-Scanner und echte Supabase-Realtime-Verbindung nicht im Test abgedeckt.

## Stand 423 – Datensicherung: Schlüsselprüfung
- `datensicherung` vergleicht `x-sicherung-key` jetzt in konstanter Zeit (`pruefeSchluessel` in `_shared/zugriff.js`), nimmt nur POST an und verlangt ein Secret mit mindestens 32 Zeichen (sonst 503 statt schwach geschütztem Zugang). Lokal mit Deno geprüft: GET 405, falscher/fehlender Schlüssel 401, zu kurzes Secret 503, richtiger Schlüssel passiert.
- **Achtung bei bestehender Installation:** Ist `SICHERUNG_KEY` kürzer als 32 Zeichen, läuft die nächtliche Sicherung nach dem Neu-Deploy nicht mehr – Schlüssel verlängern und im Cron-Job ersetzen.

## Stand 424 – Belegablage serverseitig begrenzt
- **Migration 053:** Bucket `belege` nur noch PDF/JPEG/PNG/WebP bis 20 MB (setzt die Supabase-Storage-API durch), Hochladen nur in `rechnungen/` und `wareneingang/` (keine `..`-Pfade, max. 200 Zeichen), `belege` und `sicherung` werden auf privat gesetzt. Vorher prüfte nur der Browser.
- `test_053.sql` prüft Bucket-Grenzen und Pfadregeln als Rolle `authenticated`; Gegenprobe ohne 053 rot. Der Storage-Nachbau der Test-DB hat jetzt die Spalten und Rechte wie Supabase.
- Fehler behoben: Lieferschein-Fotos wurden mit Endung `.pdf` abgelegt, jetzt `.jpg/.png/.webp` je nach Typ.
- Offen (Entscheidung nötig): Die Datenbank unterscheidet keine Benutzer – jedes Konto darf alles. Schutz ist allein die abgeschaltete Selbstregistrierung (Warnbanner seit Stand 420).

## Stand 425 – Zugang nur für freigeschaltete Mitarbeiter (Migration 054)
Bisher durfte jedes angemeldete Supabase-Konto alles; einziger Schutz war die abgeschaltete Selbstregistrierung. Jetzt zusätzlich eine Freischaltliste `mitarbeiter_zugang`:
- **Vorprüfung** `werkstatt_intern.zugang_pruefen()` als PostgREST `db_pre_request` (in `authenticator` gesetzt): blockt nicht freigeschaltete Konten bei *jeder* API-Anfrage mit 42501 – auch bei den 18 Ansichten und 18 SECURITY-DEFINER-Funktionen, die RLS umgehen. Ausnahme nur `/rpc/zugang_ich`. anon unverändert (eigene Freigaben aus 050).
- **Zweites Schloss:** einschränkende Regel `nur_mitarbeiter` auf allen Tabellen (`werkstatt_intern.nur_mitarbeiter_absichern()`); Speicher-Regeln für `belege`/`sicherung` ebenfalls an die Liste gebunden.
- **Neue Tabellen:** Spätere Migrationen müssen am Ende `select werkstatt_intern.nur_mitarbeiter_absichern();` aufrufen – `test_054.sql` schlägt sonst fehl.
- **Übergang:** vorhandene Konten werden übernommen; bei Neuinstallation wird das erste Konto per Trigger auf `auth.users` freigeschaltet, weitere nicht.
- **App:** „Noch nicht freigeschaltet“-Bildschirm (keine Datenanfragen), Einstellungen → Zugänge (freischalten/sperren, eigenes Konto nicht sperrbar, Warnung falls Vorprüfung inaktiv). **Edge Functions** verlangen zusätzlich die Freischaltung (403), vor 054 unverändert.
- **Tests:** `test_054.sql` (fremdes/freigeschaltetes/gesperrtes Konto, Selbstfreischaltung, Pfad-Ausnahme, anon, Erstkonto, Abdeckung aller Tabellen); Übernahme-Test in `datenbank.test.js`; vier Gegenproben mit absichtlich fehlerhafter 054 werden alle erkannt. Test-DB bildet jetzt `auth.users`, `auth.uid()` und `authenticator` nach. Produktionsbuild gegen simuliertes Supabase durchgeklickt.
- **Nicht geprüft:** gegen ein echtes Supabase-Projekt (insb. dass `alter role authenticator` im SQL-Editor erlaubt ist – sonst zeigt Einstellungen → Zugänge eine Warnung; die RLS-Regeln wirken trotzdem).
- README: fehlende Migrationen 017 ff. in der Einrichtungsanleitung ergänzt, Update-Ablauf beschrieben.

## Stand 426 – Vorbereitung Test auf Supabase
- `TEST-SUPABASE.md`: Checkliste für Update und Test (Migrationen 049–054, Functions, Build, Klicktests, Notfallbefehle).
- `supabase/pruefen.sql`: nur lesendes Prüfskript für den SQL-Editor (12 Zeilen OK/FEHLT mit Hinweis). In `datenbank.test.js` getestet: alles OK nach allen Migrationen, vor 054 genau die 054-Zeile FEHLT. Notfallbefehl zum Abschalten der Vorprüfung in PGlite geprüft.

## Stand 427 – Rechte für neue Supabase-Projekte (Migration 055)
- **Fehler beim ersten echten Test:** Ein neu angelegtes Supabase-Projekt meldete nach der Anmeldung „permission denied for table firma“. Neue Projekte vergeben auf neue Tabellen/Funktionen keine automatischen Rechte mehr; 001–054 haben sich darauf verlassen. Die Test-DB bildete nur das alte Verhalten nach.
- **Test-DB:** `frischeDatenbank({ rechte: 'neu' | 'alt' })`, Standard jetzt `neu`. Alle SQL-Tests laufen in beiden Modi; ohne 055 scheitern sie im Modus `neu` wie das echte Projekt.
- **055:** vergibt ausdrücklich genau die Rechte, die ältere Projekte nach 001–054 hatten (371 Zeilen, erzeugt mit `scripts/rechte-erzeugen.mjs` inkl. Spaltenrechten und GoBD-Sperren) und setzt Standardrechte für künftige Objekte (nie für anon). Neu entzogen: TRUNCATE/TRIGGER/REFERENCES für anon und authenticated (vorher z. B. TRUNCATE auf `audit_log`).
- **Vergleichstest:** alt und neu sind nach allen Migrationen Recht für Recht identisch, auch für später angelegte Tabellen/Funktionen/Ansichten.
- `pruefen.sql`: neue Zeile „055 Rechte für angemeldete Benutzer“.
- Hinweis für künftige Migrationen: Rechte ausdrücklich vergeben (`grant … to authenticated`), neue Tabellen zusätzlich mit `werkstatt_intern.nur_mitarbeiter_absichern()` absichern.

## Stand 428 – Protokoll, Live-Prüfung, Updates
- **Migration 056:** Freischalten und Sperren (`mitarbeiter_zugang`) stehen mit ausführendem Benutzer im `audit_log`. `test_056.sql` (Gegenprobe ohne 056 rot); Protokoll bleibt für Mitarbeiter unlöschbar.
- **`npm run check:live [App-URL]`** (`scripts/live-pruefung.mjs`): prüft ein echtes Supabase-Projekt von außen, nur lesend mit dem öffentlichen Schlüssel – Registrierung aus, keine Tabelle ohne Anmeldung lesbar, interne Funktionen gesperrt, Portal erreichbar, gefälschtes Token abgewiesen, Belege nicht öffentlich, Edge Functions nur angemeldet; optional Webseite (CSP, Einbettschutz, HTTPS). Gegen das Supabase-Testprojekt: alles OK. Unit-Test: jede einzeln eingebaute Lücke wird gemeldet, Nichterreichbarkeit zählt als Fehler.
- **Updates:** pglite 0.6.3, Playwright 1.66.1, supabase-js 2.120.1 (auch in allen Edge Functions, `deno.lock` neu erzeugt), React Router 7.18.8, Vite 8.4.4; Actions checkout/setup-node v7, setup-java v6. `npm audit`: 0 Lücken. Dependabot schlägt react/react-dom künftig gemeinsam vor.
- **Bewusst offen:** zxing 0.2/0.23 (Barcode-Scanner, 0.x-Sprung, braucht Kameratest am Gerät) und React 19 (großer Versionssprung).

## Stand 429 – Edge Functions: Eingaben von außen begrenzt
- **lieferschein-lesen:** neue Prüfung `eingabe.js` – nur PDF/JPEG/PNG/WebP/GIF, höchstens 10 MB, gültiges Base64, nur bekannte Modi, Diktat max. 4000 Zeichen. Vorher prüfte nur der Browser; über die API ließen sich beliebig große/fremde Dateien an die kostenpflichtige Claude-API schicken. Fehlertexte der Claude-API gehen nur noch ins Function-Log.
- **push-senden:** sendet nur an echte Push-Dienste (Google, Apple, Mozilla, Microsoft) per HTTPS; andere Endpunkte werden nicht aufgerufen, sondern deaktiviert (Schutz gegen SSRF, z. B. Cloud-Metadaten-Adressen).
- **Migration 057:** neue `push_abo`-Einträge nur mit `https://`-Endpunkt (NOT VALID, Bestand unangetastet); `test_057.sql`, Gegenprobe ohne 057 rot.
- Geprüft und in Ordnung: `mail-senden` (Empfänger geprüft, max. 10, Anhänge max. 15 MB, kein Zeilenumbruch im Betreff, Dateinamen bereinigt).
- Edge Functions müssen neu hochgeladen werden, damit die Prüfungen wirken.

## Stand 430 – Belege automatisch einordnen, Teile per Drag & Drop, Termin → Auftrag mit einem Klick
- **Postfach (Gmail/IMAP):** `postfach-abrufen` liest nach dem Abruf neue PDF-Belege automatisch aus (Function `lieferschein-lesen`, neue Leseart `beleg`: Rechnung oder Lieferschein, Belegnummer, Fahrgestellnummer je Position) und ordnet sie ein – höchstens 5 pro Lauf, der Rest beim nächsten. Abschalten mit Secret `AUTO_EINORDNEN=0`. Fehlschläge bekommen eine Notiz und bleiben im Posteingang. Im Posteingang zusätzlich „🤖 Automatisch einordnen“ zum sofortigen Durchlauf.
- **Migration 058:** `wareneingang.art` (lieferschein/rechnung), Positionen mit `fin`, `bezeichnung_beleg`, `fuer_lager`. `beleg_einlesen()` legt einen Wareneingang als Entwurf an (Buchen bleibt Handarbeit), findet oder legt Artikel an und hängt jede Position mit eindeutiger FIN direkt an den offenen Auftrag dieses Fahrzeugs (mit Artikelnr., Bezeichnung, EK; VK wie üblich). Eine Rechnung zu einem schon erfassten Lieferschein legt keinen zweiten Wareneingang an (kein doppelter Bestand). `teile_offen()` liefert die nicht zugeordneten Teile. `test_058.sql`, Gegenprobe ohne 058 rot.
- **Neue Seite „Teile zuordnen“** (Lager & Einkauf): offene Teile links, laufende Aufträge rechts – per Drag & Drop oder antippen + Auftrag antippen (Tablet). Teilmengen möglich, „FIN passt“-Knopf, „Lagerware“ blendet Teile aus (auch nach dem Buchen erlaubt).
- **Terminplan:** Klick auf eine Online-Anfrage öffnet „Als Auftrag anlegen“ bzw. „Anlegen + Check-in“ – ohne Umweg über die Anfragenliste. Nach dem Anlegen und im Termin-Dialog jeweils „🚗 Check-in“.
- Demo: Posteingang → „Beispiel-Lieferschein mit FIN“.

## Stand 431 – Öffentliche Demo
- `.github/workflows/demo.yml` baut die Demo bei jedem Push auf `main`, prüft sie im Browser und veröffentlicht sie auf GitHub Pages: https://radlingerbenedikt-cmyk.github.io/werkstatt-app/ (Settings → Pages → Source „GitHub Actions“).
- Jeder Besucher hat eine eigene Datenbank im Browser mit erfundenen Beispieldaten; keine Verbindung zu Supabase. Demo mit `noindex`, Firmenname aus der Beispiel-E-Rechnung entfernt.
- Geprüft unter dem Unterpfad mit Chromium (Android-Ansicht) und WebKit (iPhone-Ansicht, Desktop).
- **Migration 059:** „FIN passt“ auf „Teile zuordnen“ nur noch bei genau einem offenen Auftrag des Fahrzeugs (vorher wurde bei mehreren ein beliebiger vorgeschlagen); `test_059.sql`, Gegenprobe ohne 059 rot. Demo: Beispielfahrzeuge bekommen keinen zufälligen zweiten Auftrag mehr.

## Stand 563 – „Nachtschicht“ ist Standard

- Ohne eigene Wahl gilt am Gerät „Nachtschicht“, hell oder dunkel wie das Gerät. „Altes Programm“ bleibt wählbar und beginnt weiter dunkel.
- Der Standard ist der erste Eintrag in `skins.js` und steht für den ersten Aufbau auch in `index.html`; ein Test hält beide gleich. Die eigene Regel für Kundenseiten ist entfallen, sie haben denselben Standard.

## Stand 561 – Prüfbefunde vom 27.12.2026

- **Eingaben** (`src/lib/gueltig.js`, rein und getestet): E-Mail, PLZ, Telefon, IBAN, BIC, USt-IdNr., Kennzeichen, EAN, DOT, km und Zahlenbereiche. `In` nimmt `pruefe` und meldet am Feld; `pruefen([[Name, neu, Prüfung, alt]])` stoppt das Speichern. Ein unveränderter Altwert blockiert nie.
- **Migration 114** (nur Neues, mehrfach ausführbar): dieselben Grenzen in der Datenbank (`trg_moeglich`), `lieferant.iban/bic`, Rückgabe-km am Leihwagen berichtigen (alter Wert in der Notiz) und `unbenutzt_loeschen` für Fahrzeug, Artikel, Lieferant, Leihwagen, Aktionstag und offene Zählung. Hängt etwas daran, lehnt die Datenbank ab. Ohne 114 läuft die App weiter; nur Löschen, Berichtigen und die IBAN am Lieferanten melden dann einen Fehler.
- **Zahlungen** (`src/lib/offen.js`): eine Rechnung für Liste, Bank, Übersicht und Assistent. Zu viel bezahlt wird nachgefragt und als Guthaben gezeigt, falsche Zahlungen bekommen eine Gegenbuchung.
- **Abmelden** gilt nur für dieses Gerät; alle Geräte beendet weiter „Überall abmelden“.
- **Rechte in der Anzeige** bleiben bei unbekanntem Stand offen (Demo, ohne Netz). Durchgesetzt werden sie in der Datenbank, geprüft in `test_096` und den Praxis-Tests.
- **Stempeluhr**: „In Arbeit“ startet die Uhr nur, wenn es am Gerät eingeschaltet ist (`uhrLaeuftMit`). Weniger als 10 % der berechneten Zeit gilt in der Nachkalkulation als nicht gestempelt.
- **Tablet hochkant**: Handy-Aufteilung jetzt bis 899 px.

## Stand 560 – Ampel, Stempeln auf Arbeiten, Wareneingang neben dem Auftrag

- **Migration 113** (nur Neues, mehrfach ausführbar): `auftrag_zeit.position_id` und `arbeit` (Name wird mitgeschrieben und bleibt, wenn die Position gelöscht wird), `zeit_start_arbeit`. `zeit_start` ist unverändert. Ohne 113 stempelt die App wie bisher auf den Auftrag.
- **Stempeln** (`src/ArbeitWahl.jsx`): ein Tipp startet wie bisher; „Woran?“ klappt die Arbeiten auf. Vorher wählen startet darauf, nachher wählen ordnet die laufende Zeit zu, ein Wechsel beginnt einen neuen Abschnitt. Ist die Arbeit beim Nachsenden ohne Netz gelöscht, zählt die Zeit für den ganzen Auftrag.
- **Ampel** (`src/lib/prozess.js`, rein und getestet; `src/Ampel.jsx`): Check-in, Durchsicht, Kontakt, Freigabe. Im Auftrag mit Sprung zur Stelle, in „Vorgänge“ als Spalte und Filter „Prüfen“. Sie zeigt nur an und sperrt nichts.
- **Uhrzeiten** (`src/ZeitEin.jsx`): Viertelstunden, die Liste schließt sich mit der Wahl. Ein krummer Bestandswert bleibt erhalten. Die Tatzeit bei Knöllchen bleibt minutengenau.
- **Check-in-Pakete** (`src/PaketKacheln.jsx`): Der Knopf „weitere Pakete“ ging ab 30 Paketen nicht; jetzt alle nach Kapiteln. Favoriten liegen je Konto in der eigenen Ordnung (Migration 112).
- **Wareneingang im Auftrag** (`src/WareneingangLeiste.jsx`, erst bei Bedarf geladen): rechts ein- und ausblendbar, Teile ziehen oder antippen, rückgängig. Nutzt die vorhandenen Funktionen `teile_offen` und `wareneingang_zuordnen`.

## Stand 559 – Wünsche vom 27.12.: Angebot, Kundenportal, Einstellungen, freies Ordnen

- **Migrationen 110 bis 112** (nur Neues, mehrfach ausführbar). 110: `angebot` ist ein fester Abzug des Angebots, Antwort läuft über `freigabe`; `portal_lesen` zeigt einen Auftrag erst nach der Zusage. 111: eigene Rechte-Vorlagen. 112: `uebersicht.ordnung` je Konto. Fehlt eine Migration, bleibt alles Übrige benutzbar.
- **Angebot** wird beim Schließen gesichert; Neukunde direkt im neuen Auftrag; Zahlenfelder überschreiben beim Antippen (`src/lib/felder.js`); Vorgangsnummern (`src/lib/vorgaenge.js`).
- **Portal** (`src/pages/Portal.jsx`, `PortalTeil`, `PortalAngebote`): aufklappbar, holt alle 30 s Neues, behält ohne Netz den letzten Stand mit Uhrzeit.
- **Einstellungen**: Bereiche mit Suche, Adresse `?b=<bereich>`; „Wer darf was?“ stellt alle Konten nebeneinander.
- **Freies Ordnen** (`src/lib/ordnung.js` rein und getestet, `src/ordnungStand.js` Speicher, `src/Ordnen.jsx`, Werkzeug erst bei Bedarf geladen): Menü samt Leiste am Handy, Auftrag, Kundenakte, Stempeluhr, Spalten der Vorgänge, Reiter der Leihwagen. Gemerkt wird je Konto; neue Blöcke erscheinen von selbst hinter ihrem Vorgänger; Wichtiges (`fest`) lässt sich nicht ausblenden. Ausblenden ist kein Recht.

## Stand 558 – Ziehen in einem Schritt, alte offene Vorgänge vollständig

- Migration 109 `positionen_ordnen`: Die ganze Reihenfolge geht mit einer Anfrage in die Datenbank, alles oder nichts. Vorher war jeder Tausch mit dem
  Nachbarn eine eigene Anfrage; bei einem Paket in einem langen Auftrag waren das Dutzende, und ein Funkloch ließ die Liste halb sortiert zurück.
  Hat ein anderes Gerät inzwischen etwas geändert, wird abgelehnt statt überschrieben. Ohne 109 tauscht die App wie bisher.
- „Vorgänge“ lädt Offenes immer vollständig (Aufträge, Entwürfe, offene Posten), nicht nur aus den neuesten 300.

## Stand 557 – Vorgänge: Angebote, Aufträge und Rechnungen unter einem Dach

- Menüpunkt „Vorgänge“ (`pages/Vorgaenge.jsx`, Regeln in `lib/vorgaenge.js`) ersetzt „Aufträge“ und „Rechnungen“ im Menü. Die bisherigen Seiten sind
  unverändert da und tragen dieselbe Reiterleiste (`VorgangsReiter.jsx`): Alle, Angebote, Aufträge, Rechnungen. Je Vorgang eine Zeile mit den Belegen
  nebeneinander. Ohne Recht auf Rechnungen fehlen Reiter, Spalte und Knopf, die Daten werden dann auch nicht geladen.
- Positionen (`lib/positionsart.js`): Farbe und Schild je Art (Teil, Arbeit, Paket, Sonstiges), Summe je Art, Plausibilität gleich an der Zeile.
  Die Farben sind eigene Werte (`--art-…`), weil im Aussehen „Altes Programm“ sonst alles grün wäre. „Paket“ heißt: Einheit „pausch.“ oder eine
  „inkl.“-Zeile. Pakete ohne Festpreis zerfallen wie bisher in Teile und Arbeit.
- Ziehen: Mit der Maus an jeder freien Stelle der Zeile, mit dem Finger am Griff. Ein Festpreis-Paket nimmt seine „inkl.“-Zeilen mit.
- Plausi-Wächter: „inkl.“-Teile eines Festpreises melden nicht mehr „kostet 0 €“.

## Stand 557 – Dritter Bildschirm für Eingaben

- „3. Bildschirm: Eingabe“ in der Seitenleiste (`Fenster.jsx`, `lib/fenster.js`): eigenes Fenster neben dem zweiten, beginnt beim Check-in.
  Aufträge und Kunden öffnen dort selbst, nicht im Hauptfenster. Gespeichertes erscheint in den anderen Fenstern von allein,
  offene Eingaben werden nie überschrieben. Ein zweiter Klick holt das vorhandene Fenster nach vorn, statt ein weiteres zu öffnen.

## Stand 557 – Werkstatt frei einrichten

- **Einstellungen → Werkstatt einrichten** (`WerkstattEinrichten.jsx`, `lib/werkstatt.js`, Migration 108): Bühnen und Arbeitsplätze mit einem Tipp anlegen,
  frei benennen, ordnen, mit Bezeichnung und Hinweis versehen, ausblenden. Gelöscht wird kein Platz, alte Aufträge verweisen darauf.
  Dieselbe Liste steht weiter unter Terminplan → Buchung einrichten. Die Art (`hebebuehne.art`) bleibt für die Online-Buchung.
- **Mitarbeiter** (`werkstatt_mitarbeiter`): Name, frei wählbare Aufgabe, fester Platz, wahlweise mit Konto verknüpft. Das ist nur eine Namensliste,
  Rechte hängen allein am Konto. Namen stehen am Auftrag zur Auswahl und am Platz in der Halle. Löschen geht, weil es Personendaten sind.
- Vor dem Einspielen von 108 bleiben Name und Art der Plätze änderbar, die Mitarbeiterliste zeigt einen Hinweis.

## Stand 556 – Stempeluhr zeigt sich nicht mehr mehrfach

- Auf der Auto-Seite der Halle und im Auftrag hatten „Freigaben“ und „Arbeitszeit“ denselben React-`key` (0). Bei jedem Takt der laufenden Uhr kam eine
  weitere Karte dazu. Betroffen war nur die Anzeige, keine gespeicherte Zeit. Test: `tests/e2e/stempeluhr.spec.js`. Alle Seiten mit der
  Entwicklerfassung von React abgesucht: keine weiteren doppelten Kennungen.

## Stand 555 – Inhaber-Schutz und Notzugang

- **Inhaber-Konto** (Migration 107, `Notfall.jsx`): Ein Chef-Konto kann niemand sperren, herabstufen oder löschen, auch nicht in Supabase unter
  Authentication. Durchgesetzt wird das mit Auslösern in der Datenbank. Beim Einspielen wird niemand Inhaber; der Chef trägt sich selbst ein,
  weitergeben kann nur er. Wer den SQL-Editor bedienen darf, kann den Schutz aufheben (Anleitung im Kopf der Migration).
- **Notfall-Codes:** acht Einmal-Codes zum Ausdrucken, gespeichert nur als Prüfwert. Sie gelten nur nach richtigem Passwort, nur für das eigene Konto,
  nach fünf Fehlern ist eine Stunde Pause. Ein gültiger Code entfernt die alte Code-App und meldet alle anderen Geräte ab.
- **Sicherheits-Check** nennt fehlenden Inhaber, fehlendes zweites Chef-Konto und fehlende Notfall-Codes.

## Stand 554 – Mehrfachauswahl, zweites Fenster, Namen, Rechte, Chats löschen, Zusammenführen

- **Mehrfachauswahl** (`Auswahl.jsx`): Speisekarte, Zusatzarbeiten und Pakete werden angetippt, stehen sichtbar in einer Leiste und werden gemeinsam
  gebucht. Schlägt eine Buchung fehl, bleibt der Rest ausgewählt. Der Handscanner bucht weiter sofort.
- **Zweites Fenster** (`lib/fenster.js`, `Fenster.jsx`): eigenes Fenster ohne Menü für den zweiten Bildschirm. Nach dem Speichern lädt das andere Fenster nach
  (`useLive`), Einzelheiten öffnen im Hauptfenster. Zwischen den Fenstern gehen nur Seitenadressen, keine Daten. Offene Eingaben werden nie überschrieben.
- **Namen** (Migration 104, `lib/team.js`): Angemeldet wird mit E-Mail, gezeigt wird der Name. Gespeichert bleibt die E-Mail, auch in Protokollen.
- **Rechte je Funktion:** Vorlagen Werkstatt, Lager, Annahme, Meister, Buchhaltung, Büro; darunter steht, was verborgen bleibt.
  „Beträge verbergen“ macht Kennzahlen und Betragsspalten auf einem Gerät unscharf. Das ist Sichtschutz, kein Recht.
- **Chats löschen** (Migration 105): ganzer Chat mit Grund, Recht „Löschen“, Vermerk ohne Inhalt. Vorschau in Meldungen und Protokollkopien gehen mit.
  In Sicherungen bleibt der Text, bis sie ablaufen. Aufbewahrungspflicht von Absprachen: Hinweis im Fenster, Entscheidung beim Betrieb.
- **Einwilligung im Portal** (Migration 105): nur für Werbung, nie vorangekreuzt, Widerruf mit demselben Klick, angekreuzter Satz als Nachweis.
  Der Satz steht in `lib/datenschutz.js` und ist rechtlich noch nicht geprüft.
- **Aufträge zusammenführen** (Migration 106): gleiches Auto, gleicher Kunde, beide offen. Nachweise bleiben am alten Auftrag, der auf den neuen verweist.
- **Langsames Netz:** Wer eine Seite verlässt und zurückkommt, bevor gespeichert ist, sah dauerhaft den alten Text. Jetzt lädt der Auftrag nach
  (`useAendern.js`, Praxistest E24).
- **Bühnenplan als Bild** (`AutoOben.jsx`): Bühnen und Hof von oben, umschaltbar auf Liste.

## Stand 553 – km-Stände, breite Bildschirme, Mechaniker und Berater

- **km-Stände:** eigene Liste in der Fahrzeughistorie aus Aufträgen, Rechnungen und Fahrzeug (`kmVerlauf`), ohne Migration. Rückschritte werden
  markiert, nicht geändert. Zwischenstände, die nur am Fahrzeug überschrieben wurden, stehen weiter nur im Protokoll.
- **Breite Bildschirme:** ab 1750 px nutzt die Seite die ganze Breite.
- **Mechaniker und Berater:** zwei Felder am Auftrag, Migration 103. Vor dem Einspielen bleiben die Felder einfach unsichtbar.

## Stand 552 – Kundenportal am Auftrag, Bremsflüssigkeit, Teile für alle Aufträge

- **Kundenportal am Auftrag:** Knopf „Kundenportal“ (`PortalKnopf.jsx`): ansehen, Link kopieren oder auf jedem Kontaktweg schicken.
- **Hinweis beim Kunden:** Kommt eine neue Nachricht der Werkstatt, zeigt es der offene Tab (Titel, Knopf, auf Wunsch Browser-Hinweis).
  Der Hinweis nennt nie den Text (`lib/portalhinweis.js`).
- **Einfügen mit Strg+V:** Bilder und Dateien landen im zuletzt angeklickten Bereich (`DateiAblage.jsx`). Bei mehreren Feldern wird nicht geraten.
- **Ausgewählt:** Kennzeichen, Auto und Kunde stehen im Auftrag, bei „Neuer Auftrag“ und im Check-in in einer Leiste (`Gewaehlt.jsx`).
- **Bremsflüssigkeit:** Termin am Fahrzeug eintragbar, erscheint im Check-in und unter „Kunden binden“ (`lib/bremse.js`). Er liegt in
  `wartungsintervall` wie beim Etikett, ohne Migration. Ein späterer Auftrag mit Wechsel macht ihn ungültig, „geprüft“ nicht.
  Im Verlauf steht die Erinnerung als „Inspektion“, weil die Datenbank keinen eigenen Anlass kennt.
- **Bestellungen → Für Aufträge:** alle Teile offener Aufträge mit Stand, ankreuzen und bestellen (`TeileBedarf.jsx`, `lib/teilebedarf.js`).
  Lagerteile bekommt der ältere Auftrag. Es entstehen Entwürfe, verschickt wird weiter von Hand.
- **Fahrzeugschein-Scanner:** Fehlt ein Feld, das auf jedem Schein steht, liest er noch einmal etwas anders gedreht und größer. Ergänztes ist „bitte prüfen“.
  Anlass: Auf dem Linux-Server fiel das Kennzeichen durch, auf dem Mac nicht.
- **Behoben:** Nach dem Speichern der Einstellungen konnte schnelles Zurückkommen kurz die alten Werte zeigen. „Gespeichert“ erscheint jetzt
  erst, wenn die neuen Werte geladen sind.
- **Tasten im Auftrag:** T, P, E, H (`data-taste`). Sie öffnen oder springen nur. Abschalten wie bisher unter „Optik“.

## Stand 551 – Fahrzeugschein-Scanner verträgt schiefe Fotos

- **Ursache:** Schon 3° Schräglage kostete mehr als die Hälfte der Angaben, ab etwa 10° kam „nicht lesbar“.
- **Gerade richten:** `schraeglage()` in `schein-bild.js` misst die Neigung (±15°, quer und hochkant), danach wird gelesen.
- **Zweimal lesen:** Die zweite Lesung zoomt auf den Schein und ist etwas größer. `vereinen()` füllt Lücken. Ohne „bitte prüfen“ bleibt nur, was beide gleich lesen, oder eine FIN mit richtiger Prüfziffer.
- **Feldnamen nachlesen:** Die winzigen Namen („7.1“, „F.2“) fehlten oft, dann blieb das Feld leer. `ohneFeldnamen()` sucht Werte ohne Namen, diese Stellen werden dreifach vergrößert und nachgelesen.
- **Schärfer:** Das Foto bleibt bis 4000 Punkte groß (vorher 3000).
- Der Scanner wird jetzt auch mit Safari-Technik geprüft.

## Stand 550 – Fahrzeugschein als Maske

- **`src/ScheinMaske.jsx`**: alle Felder der Zulassungsbescheinigung Teil I mit Feldnummer in drei Blättern wie auf dem Papier, dazu die nächste HU. Im Check-in nach dem Foto und beim Kunden je Fahrzeug über „Schein“, dort auch „Vom Foto füllen“. Die Felder stehen in `src/lib/scheinfelder.js`.
- **Karten am Handy:** `handy: 'unten'` legt eine Spalte über die ganze Breite unter die Karte, z. B. für mehrere Knöpfe.
- **Speichern:** Was es am Fahrzeug schon gab (Kennzeichen, FIN, HU …), bleibt in `fahrzeug`. Die übrigen Felder kommen in die neue Tabelle `fahrzeugschein` (**Migration 101**, eigene Tabelle, damit sich der Rechnungsstand nicht ändert). Ohne 101 arbeitet die App weiter, nur diese Felder werden nicht gespeichert.
- **Lesen:** zuerst nach Feldnummer und Form. Ist die Feldnummer unlesbar, zählen Leistung, Farbe und Genehmigungsnummer nach ihrer Form und bleiben gelb. Zwei verschiedene Treffer: lieber leer.
- **Datenschutz:** Auskunft und Löschen des Kunden schließen die neue Tabelle ein. 101 ergänzt die Funktionen nur, weil 071, 077 und 085 sie seit 067 erweitert haben.
- **Push-Auslöser (Migration 102, am 25.12.2026 ins echte Supabase eingespielt):** Eine neue Meldung ruft `push-senden` selbst auf, mit eigenem Zufallsschlüssel aus dem Vault (`dienst_key`) statt des Hauptschlüssels. Der Webhook aus dem Dashboard schickt den Schlüssel als `apikey`, den prüft unsere Funktion nicht.

## Stand 549 – Werkstatt-Speisekarte 1–200, Preise änderbar

- `src/lib/karte200.js`: 168 Arbeiten in 20 Kapiteln aus dem Dokument „Werkstatt-Speisekarte 1–200“, ohne Preise. Verweise („Nr. 3 plus …“) sind ausgeschrieben, weil die Beschreibung auf der Rechnung steht.
- **Übernehmen** (`karteUebernehmen`, `umzugsfolge`): Gleicher Name behält Preis und Inhalt und bekommt die neue Nummer. Andere eigene Arbeiten rücken ab 301, Mehraufwand ab 201, Kleinigkeiten ab 231. Gelöscht wird nichts. Keine Datenbank-Änderung.
- **Preis offen** = Festpreis 0. So landet die Arbeit beim Buchen im Auftrag; ohne Preis und ohne Position würde `paket_einfuegen` gar nichts eintragen. Der Plausi-Wächter warnt vor der Rechnung.
- **Preise ändern** (`KartenPreise`): alle Preise inkl. MwSt. in einer Liste, auf Wunsch prozentual. Hat inzwischen ein anderes Gerät denselben Preis geändert, wird er nicht überschrieben.
- **Karte für Kunden** als PDF (`kundenkartePdf`) mit Beschreibung und Preis, ohne Preis „auf Anfrage“.
- Suche in der Karte, bei „Paket hinzufügen“ und im Check-in, weil die Listen jetzt lang sind.
- **Fahrzeugschein ohne KI-Dienst:** Der Knopf im Check-in liest den Schein auf dem Gerät (`src/lib/schein-foto.js`, `schein-bild.js`, `schein-lesen.js`; Texterkennung Tesseract 7.0.0 in `public/ocr/v1`, `src/vendor`, Herkunft und Lizenz in `LIES-MICH`). Das Bild verlässt das Gerät nicht. Die FIN gilt nur mit passender Prüfziffer als sicher, unsichere Felder sind gelb. Beispielbild und FIN im Test sind erfunden.
- **Startpaket** 1682 kB statt 1722 (Grenze 1700): `PaketWahl` steht in eigener Datei, sonst hing die ganze Speisekarte am Start. Karten-Logik in `speisekarte-liste.js`, nur aus nachgeladenen Seiten einbinden. `sicherheitsheader` verdeckt die Meldung eines gescheiterten Baus nicht mehr.
- **Push-Schlüssel:** `node scripts/push-schluessel.mjs <Adresse der App>` erzeugt das Paar, trägt den öffentlichen in `.env.local` ein und legt den privaten nur in die Zwischenablage.

## Stand 548 – Check-in, Freigabe, Kontaktwege

- **Profil unter 2,5 mm** gilt als „jetzt nötig“ (rot), in der Durchsicht und im Reifenhotel (`PROFIL_ROT`).
- **Durchsicht:** nur Mängel antippen, dann „Angesehen: übrige … in Ordnung“. Punkte für die Bühne zählen nur mit, wenn das Auto dort steht. Ohne diesen Druck gilt weiter nichts als geprüft: Prüfbericht und Unterschrift sollen nichts behaupten, was niemand angesehen hat.
- **Fehlt ein Preis**, steht statt der Summe „Ein Preis fehlt noch“.
- **Freigabe:** Textbausteine mit hinterlegtem Preis, „Neu anfragen“ nach Ablehnung oder Rückzug (die alte Anfrage bleibt stehen), mehrere Anfragen in einer Nachricht (`FreigabeSenden liste`), auch direkt nach dem Check-in. Jede Arbeit behält ihren eigenen Link. Am Handy steht die Karte jetzt unter „Arbeit“ statt „Fotos & Chat“.
- **Kontakt:** Jedes Nachrichtenfenster bietet neben E-Mail auch WhatsApp, SMS, Telegram, Signal und „Text kopieren“. Diese Wege öffnen nur die App mit dem Text; ob gesendet wurde, weiß die Werkstatt-App nicht und vermerkt es deshalb nicht.

## Stand 547 – Eingaben einfacher

- **HU nur Monat und Jahr** (`DatumEin monat`): „1126“, „11/26“ oder „11.2026“. Gespeichert wird der letzte Tag des Monats, `huVorbei` rechnet bis Monatsende. Alte Einträge mit genauem Tag bleiben unverändert, bis jemand das Feld ändert.
- **Datum frei tippen** (`DatumEin`): „010318“, „1.3.18“. Unlesbares bleibt stehen und wird gemeldet, nicht verschluckt.
- **km-Datum** wird bei neuem km-Stand von selbst auf heute gesetzt.
- **FIN:** Prüfziffer zum Vergleich mit Feld 3 im Fahrzeugschein (`finPruefziffer`). Sie wird nicht gespeichert.
- **Bank:** BIC groß, IBAN beim Ändern geprüft und in Vierergruppen angezeigt, gespeichert wie bisher ohne Leerzeichen; auf Rechnung, Mahnung, Mail und im Portal ebenfalls gruppiert. XRechnung und GiroCode entfernen Leerzeichen wie bisher.
- Test „Übersicht: Listen kurz“ hängt nicht mehr davon ab, wie viele Demo-Rechnungen am Tag überfällig sind.

## Stand 546 – Fehler aus der Rückmeldung vom 25.12.

- **Portal-Link:** `portalLinkFuer(kundeId)` liest den Link unmittelbar vor dem Verschicken frisch und legt bei Bedarf einen an. Vorher kam er aus der geladenen Seite: Der Chat erzeugte bei jeder E-Mail einen neuen Link und machte den vorigen ungültig. Detailseiten und Chats werden je Kunde/Auftrag neu aufgebaut (`key`), damit weder Link noch angefangener Text vom vorigen Kunden stehen bleiben.
- **Check-in-Suche:** zeigt auch nach einer Wahl wieder Treffer, findet Kunden ohne Auto, sagt „nichts gefunden“ und meldet Ladefehler. Eine langsam ladende Wahl überschreibt keine neuere Eingabe.
- **Annahmeprotokoll:** `ProtokollKnopf` oben am Auftrag, in der Fahrzeugannahme und in der Halle.
- **Stempelzeiten:** je Tag eine Zeile mit Summe, einzelne Zeiten zum Aufklappen (`jeTag`).
- Neuer Auftrag: Hat der Kunde genau ein Auto, ist es gewählt.

## Stand 545 – Design „Altes Programm“

- Neues Design aus der Demo im Chat „Werkstatt-App Frontend“, nur das Aussehen, keine Funktionen: `src/altes-programm.css` (alles unter `[data-skin='terminal']`), Farben gerechnet in `src/lib/rohrfarbe.js`, Vorgabe in `skins.css`.
- Einstellungen → Darstellung: Farbe (Grün, Bernstein, Eisblau, Weiß, eigene), ein- oder mehrfarbig, große Schrift, Bildröhre. Pro Gerät in `werkstatt-altes-programm`.
- Es war bis Stand 562 der Standard (erster Eintrag in `skins.js`) und beginnt dunkel. Wer schon ein Design oder Hell/Dunkel gewählt hat, behält es. Zurück zum alten Standard: „Nachtschicht“ wählen, oder für alle: die Reihenfolge in `skins.js`, `standardSkin` in `theme.js` und die Zeile in `index.html` zurückdrehen.
- Kundenseiten (Portal, Freigabe, Online-Termin, Impressum, Widerruf, Datenschutz) bleiben ohne eigene Wahl bei „Nachtschicht“. Die Regel steht in `theme.js` und `index.html`, ein Test hält sie gleich.
- Gedruckt wird weiter schwarz auf weiß in normaler Schrift.
- Abweichung von der Demo: Der gewählte Menüpunkt ist selbst gefüllt statt vom gleitenden Balken, sonst wäre er unlesbar, wenn der Balken danebenliegt. Fenster sind fast deckend.
- Die Skin-Prüfung startet jetzt mit einem festen Design. Sonst hätten die am `<html>` stehenden Farben des neuen Standards alle anderen überdeckt.

## Stand 544 – Selbst speichernde Felder verlieren nichts mehr

- `src/Selbst.jsx`: Textfelder, die beim Verlassen speichern (Auftrag, Rechnungsentwurf, Wareneingang, Bezeichnung der Positionen, Leistungen und Arbeitsplätze im Plan). Scheitert das Speichern, bleibt der Text rot markiert stehen, mit „Nochmal speichern“. Vorher sah er aus wie gespeichert.
- Hat jemand anderes den Wert während des Tippens geändert, bekommt `speichern` den alten Wert mit, und `useAendern` fragt nach.
- Zahlenfelder (`feldSpeichern`): Scheitert das Speichern, steht wieder der gültige Wert da. Dafür muss `speichern` bei Erfolg `true` liefern.
- `src/lib/felder.js`: Die Zurück-Taste verlässt zuerst das Feld. Vorher war mitten im Tippen alles weg. Beim Schließen der App fragt der Browser nach, solange ein Feld nicht gespeichert ist.

## Stand 543 – Vertippte Zahlen löschen nichts mehr

- Fehler behoben: Eine vertippte Berater- oder Mandantennummer („29O98“) wurde als „gespeichert“ gemeldet, gelöscht war aber die alte Nummer. Grund: `Number()` lieferte NaN, und `aendernMit` hielt NaN für „leer“.
- `aendernMit` (`src/lib/aendern.js`) bricht jetzt bei jedem NaN ab, auch in Listen und Unterfeldern. Das gilt für alle Formulare, die über `useAendern` speichern.
- `ganzeZahl` (`src/lib/zahl.js`) nennt bei DATEV-Nummern, DATEV-Konten und den Feldern der Online-Buchung das Feld und die erlaubten Grenzen.
- DATEV-Einstellungen und „Buchung einrichten“ behalten Angefangenes beim Seitenwechsel (`useMerkForm`, wie Stand 541).

## Stand 542 – Fenster fragen nach, bevor Eingaben verloren gehen

- `Modal` in `src/ui.jsx`: Esc, ✕, Klick daneben und die Zurück-Taste fragen „Eingaben verwerfen?“, wenn etwas eingetippt wurde (`src/useEingaben.js`). Leere oder wieder geleerte Fenster gehen sofort zu, „Abbrechen“ fragt nicht.
- Nicht mitgezählt: Suchfelder, Passwörter, Auswahllisten, Häkchen, gesperrte Felder. Einzelne Felder nimmt `data-ohne-frage` aus.
- `eingaben` am `Modal`: `true`, wenn etwas anderes als Text verloren ginge (Kreuze und Fotos der Durchsicht, Unterschrift, diktierte Positionen), `false` für Fenster, die nie fragen sollen (Druck, Scanner).

## Stand 541 – Angefangene Einstellungen gehen nicht mehr verloren

- `src/useMerkForm.jsx`, `src/lib/ungespeichert.js`: In „Einstellungen“ und „Impressum und Widerruf“ blieb Getipptes bisher nur bis zum Seitenwechsel. Jetzt ist es beim Zurückkommen noch da, oben steht „… noch nicht gespeichert“ mit „Jetzt speichern“ und „Verwerfen“. Vor dem Neuladen oder Schließen fragt der Browser nach.
- Gemerkt wird nur im Arbeitsspeicher, je Konto, beim Abmelden weg. Gespeichert wird nie von selbst.
- Hat inzwischen jemand anders dasselbe Feld geändert, fragt das Speichern wie gewohnt nach.

## Stand 540 – Kurzbefehle mit Ziffern

- `src/Kurzbefehle.jsx`: Leiste unten am PC (ab 1001 Pixel) wie in der Optik-Demo. 1 Übersicht, 2 Aufträge, 3 Terminplan, 4 Suchen, 5 Neuer Auftrag, 6 Check-in, 7 Kunden, 8 Rechnungen, 9 Optik, `?` zeigt alle Kürzel. Sie öffnet nur Seiten, ohne Recht fehlt der Eintrag. Neue Kürzel kommen in `src/lib/kurzbefehle.js`.
- **Schutz vor Versehen:** Es zählt nur eine einzelne Ziffer mit einer Viertelsekunde Ruhe davor und danach. Handscanner und Beträge, die neben das Feld getippt werden, lösen nichts aus. In Feldern, Fenstern und beim Ziehen sind die Ziffern aus. Esc verlässt ein Feld. Wo die Leiste ausgeblendet ist (Handy, Check-in, Auto in der Halle), wirken auch die Ziffern nicht.
- Abschaltbar unter Einstellungen, Dieses Gerät („Kurzbefehle“), gilt je Gerät.

## Stand 539 – Etikettenvorlagen für alle Geräte

- **Migration 100** (`etikett_vorlage`): Eigene Vorlagen sehen alle im Betrieb. Gelöscht wird nur ausgeblendet, Änderungen stehen im Protokoll. Jeder freigeschaltete Mitarbeiter darf Vorlagen ändern.
- **Ohne Migration 100** läuft die App wie bisher, das Gerät merkt sich die Vorlagen selbst (`src/lib/etikettvorlagen.js`). Danach erscheinen solche Vorlagen als „nur hier“ und ziehen beim nächsten Speichern um.

## Stand 538 – Etikettengrößen und Vorlagen

- **Mehr Rollen** (17 statt 7, `FORMATE`) und **A4-Bögen für normale Drucker** (`BOEGEN`: 24, 21, 14, 8 Stück). Das erste freie Feld ist wählbar, das Gerät merkt sich, wo der angefangene Bogen weitergeht. Auch für Reifenetiketten.
- **Gestaltung** der Wartungszettel: Klassisch, Großer Termin, Schwarzer Kopf, Kurz.
- **Vorlagen:** sechs mitgelieferte und eigene, mit Platzhaltern wie `{Kennzeichen}` (`FELDER`). Unbekannte Platzhalter nennt die App, Zeilen ohne Angabe fallen weg. Eigene Vorlagen liegen im Speicher des Geräts; für alle Geräte bräuchte es eine Tabelle.
- **Ohne Auto:** Knopf „Etiketten“ unter Artikel & Lager.

## Stand 537 – Stillgelegte Kunden und Autos

- **Keine Auswahl mehr:** Autos eines stillgelegten Kunden standen noch im Check-in und in der HU-Abrechnung, stillgelegte Autos noch in „Neue Rechnung“ und im Reifenhotel. In der Kundenakte fehlt dort jetzt auch der Knopf „Auftrag“.
- **Keine Erinnerung mehr:** `nurAktive` in `src/lib/daten.js` filtert Erinnerungen und Reifenangebote, Übersicht und Leitstand beachten beides bei der HU. Die Sichten in der Datenbank sind unverändert, keine Migration.
- **Halten-Knopf steht still:** Fenster mit Halten-Knopf öffnen ohne Bewegung. Wer sofort drückte, dem glitt der Knopf unter der Maus weg, und das Festschreiben brach ohne Hinweis ab.
- **Dringendes zuerst:** „Kunden binden“ zeigte die ersten Einträge in zufälliger Reihenfolge, jetzt nach Fälligkeit.
- **Auffindbar bleibt alles:** Kundenliste mit „auch stillgelegte“, die Suche (Strg K) zeigt sie mit Hinweis, die Akte hat „Wieder aktivieren“. Anonymisierte Kunden erscheinen nicht.
- **Ein QR-Code je Auto:** Der Knopf „QR“ in der Kundenakte erzeugte einen anderen Code als die Etiketten, den nur eine Seite lesen konnte. Er erzeugt jetzt denselben, und die alten Codes funktionieren überall.

## Stand 536 – Checks für Autos

- **Fertige Prüflisten** in der Durchsicht (Check-in, Auftrag, Halle): Winter-, Frühjahrs-, Urlaubs-, Gebrauchtwagen-Check und HU-Vorprüfung. Es sind Auswahlen aus den vorhandenen Punkten (`CHECKS` in `src/lib/durchsicht.js`), keine Migration. Der zur Jahreszeit passende steht vorn.
- **Vollständig** heißt: jeder Punkt des Checks ist angekreuzt. Das wird aus den Kreuzen abgeleitet und nicht extra gespeichert, es kann also nicht auseinanderlaufen.
- **Prüfbericht** als PDF für den Kunden (`src/lib/pruefbericht-pdf.js`): Befunde mit Begründung, was in Ordnung ist, und der Hinweis, dass Ungenanntes nicht geprüft wurde.

## Stand 535 – Etiketten und QR-Code im Auto

- **Etiketten** (`src/Etiketten.jsx`, Inhalte `src/lib/etiketten.js`, PDF `src/lib/etiketten-pdf.js`): Ölwechsel, Bremsflüssigkeit, Kühlmittel, Klimaservice, Getriebeöl, Zahnriemen, Inspektion, Batterie, Radschrauben, QR-Code, Schlüsselanhänger, freier Text. Erreichbar in Auftrag, Halle und Fahrzeughistorie. Was laut Positionen gemacht wurde, steht vorn.
- **Größe:** gängige Rollen oder eigene Maße, das Gerät merkt sie sich. Die Vorschau ist das echte PDF.
- **Drucken ohne Umweg** (`src/lib/drucken.js`): Die Seite hat genau die Größe des Etiketts, 300 dpi, nur Schwarz.
- **Abstände werden nie geraten.** Monate und km trägt der Betrieb ein, danach schlägt das Gerät sie vor. Auf Wunsch wird der Termin als Wartung am Auto gemerkt (`wartung_erfassen`, keine Migration) und steht in der Historie.
- **QR im Auto:** `F-` und die ersten 12 Stellen der Fahrzeug-ID, keine Kundendaten. Scannen geht im Check-in, in der Halle und mit dem Handscanner überall. Offener Auftrag: der öffnet sich, sonst die Historie. Nach einem Halterwechsel führt der alte Aufkleber über die FIN zum heutigen Eintrag.
- **Reifenetiketten** gibt es jetzt für jede Rolle, 100 × 60 bleibt die Vorgabe.
- **Rechte-Test genauer:** `tests/leck.test.js` suchte nach „6284“ und konnte an zufälligen Kennungen oder Uhrzeiten anschlagen. Jetzt zählt nur der Betrag, mit Gegenproben.

## Stand 534 – Kontaktwege und kurzer Check-in

- **Kontaktwege:** Im Check-in sind mehrere möglich. `auftrag.kontakt_weg` ist freier Text und enthält jetzt z. B. `whatsapp,sms`, alte Einträge bleiben gültig, keine Migration. Logik in `src/lib/kontakt.js`.
- **`KontaktKnoepfe`:** Anrufen, WhatsApp, SMS und E-Mail an Auftrag, Halle und Kunde. Gewünschte Wege stehen vorn. WhatsApp und SMS gibt es auch bei einer Festnetznummer, E-Mail auch ohne hinterlegte Adresse. Der Terminplan wählte bei `0049…` eine falsche WhatsApp-Nummer.
- **Kurzer Check-in:** Fahrzeug, Auftrag, Abschluss. Die Wahl merkt sich das Gerät. Am Ende führt ein Knopf zurück in den ausführlichen Weg, ohne dass etwas verloren geht.
- **Kein falsches „keine Vorschäden“:** Wurde kein Zustand aufgenommen, steht das so in Zusammenfassung, Bestätigung und Protokoll (`zustandErfasst`).
- **Über 1.000 Zeilen:** War schon über `src/lib/seiten.js` gelöst. E20 prüft es jetzt am ganzen Ablauf mit 1.150 Artikeln.

## Stand 533 – Kaputte Dateien beim Einlesen

- `src/lib/dateilesen.js`: `dateiLesen(datei, zweck)` prüft vor allem anderen auf leer, zu groß, nicht lesbar und falsche Sorte. Die Sorte kommt aus dem Inhalt, nicht aus dem Namen. Genutzt von Datenübernahme, Preisliste, Warenkorb, Kontoauszug, E-Rechnung, Lieferschein und HU-Abrechnung.
- **CSV:** Ein Zollzeichen mitten im Feld (`Felge 15" Stahl`) verschluckt nicht mehr den Rest der Datei. Fehlt ein schließendes Anführungszeichen, bricht das Einlesen mit Zeilennummer ab. „Unicode-Text“ aus Excel (UTF-16) wird gelesen.
- **Kontoauszug:** Ein Umsatz mit unlesbarem Datum oder Betrag stoppt das Einlesen, statt still zu fehlen. `1.234` sind 1.234 €, `12,50-` ist ein Abgang.
- **E-Rechnung:** Beschädigte oder mit Passwort geschützte PDFs bekommen eine deutsche Meldung. XML in Windows-Kodierung behält Umlaute.
- **Halten-Knopf:** Es zählt die Zeit aus den Ereignissen, nicht nur die eigene Uhr. Auf einem hängenden Gerät kam das Loslassen sonst zuerst an, und nichts passierte (GitHub-Lauf zu Stand 532, Test B5).

## Stand 532 – neue Oberfläche aus der Effekte-Demo

Vorlage ist die Demo aus dem Chat „Werkstatt-App Frontend“ (`~/effekte-demo/index.html`). Am 24.12.2026 freigegeben und vom Zweig `optik` übernommen.

- **Farben:** Nachtschicht hat jetzt auch eine helle Fassung und ist Standard für Geräte ohne eigene Wahl. Neu ist „Eigene Firmenfarbe“: `src/lib/firmenfarbe.js` rechnet aus einer Farbe lesbare Töne für hell und dunkel. Gilt wie alle Skins je Gerät.
- **Effekte** (Einstellungen → Darstellung): Voll, Dezent (Vorgabe), Aus oder einzeln Bewegung, Glas, Farbverlauf, 3D. Werte in `src/lib/optik-werte.js`, Steuerung in `src/lib/optik.js`, Stile in `src/optik.css`. Alles hängt an Attributen von `<html>`, ohne `data-fx` bleibt die App schlicht. „Bewegung reduzieren“ im System gilt weiter.
- **Glas** liegt auf `::before` statt auf dem Fenster selbst, sonst stünden Fenster im Fenster falsch. Kein eigenes `-webkit-backdrop-filter` schreiben: Der Bauschritt streicht sonst die Fassung für Chrome.
- **Tag und Nacht** wächst als Kreis aus dem Schalter (2 Sekunden, einstellbar). Ein Klick währenddessen beendet den Wechsel und kommt an.
- **Halten statt Klicken** (`HaltBtn`, `dialog.confirm(…, { halten: true })`): Position löschen, Stornieren, Festschreiben. Die Warntexte vor dem Festschreiben bleiben. Vorleser und Sprachsteuerung lösen direkt aus.
- Aus der Demo noch nicht übernommen: Ladekreis mit Häkchen im Knopf, Zeile wächst zur Seite, laufende Beträge.

## Stand 531 – Uhrzeiten immer in Werkstattzeit

Zeitpunkte wurden an rund 25 Stellen in der Uhrzone des Geräts angezeigt, und die Belegung der Leihwagen rechnete mit den Tagen des Geräts. Mit einem Handy im Ausland oder einem falsch eingestellten PC standen Reservierungen am falschen Tag.

- `zeitText(d, form)` in `src/lib/format.js` zeigt jede Form immer in Berliner Zeit, reine Tage bleiben genau dieser Tag. Nicht mehr `toLocaleTimeString` ohne `timeZone` in Seiten verwenden, `tests/werkstattzeit.test.js` passt darauf auf.
- Leihwagen: Belegung, Vorschlag 8 Uhr und Rückgabe 17 Uhr laufen über `kalender.js`, auch an den Tagen der Zeitumstellung (23 und 25 Stunden).
- Check-in: „Abholung geplant“ wird als Werkstattzeit gespeichert.
- „Verlängern“ lehnt unmögliche Daten ab (`rueckgabeLesen`). Der 31.02. wurde vorher still zum 3. März.
- HU-Ablauf und 18. Geburtstag bei der Ausgabe zählen nach Kalendertag.
- Rechnungen und Mahnungen (`pdf.js`, `mahnung.js`) sind unverändert.

## Stand 530 – Fahrzeughistorie mit Artikelnummern
- **Neue Seite `/fahrzeug/:id`** (`src/pages/Fahrzeughistorie.jsx`, Logik in `src/lib/fahrzeughistorie.js`): alle Besuche eines Autos, der neueste zuerst, mit Datum, km-Stand, gefahrenen Kilometern seitdem, Arbeiten und Teilen samt Artikel-, Hersteller- und Bestellnummer. Suche nach Teil, Nummer oder Arbeit, Schalter „nur Teile“. Erreichbar über „Historie“ in der Kundenakte und im Auftrag.
- Stornierte Aufträge und aufgehobene Rechnungen fehlen. Rechnungen ohne Auftrag erscheinen nur mit dem Recht „Rechnungen“. Keine Preise auf der Seite.
- **Nummern unter der Bezeichnung** (`src/TeilNr.jsx`) auch in den Positionen von Auftrag und Rechnung und in der Halle. Reine Anzeige am Bildschirm, gedruckte Rechnungen sind unverändert.
- Der PostgREST-Nachbau versteht jetzt Einbettungen in Einbettungen.

## Stand 529 – Monats- und Jahreswechsel
- **Gemessen:** Rechnungen genau auf den Grenzen (31.12., 01.01., 29.02., Zeitumstellung, Storno erst im neuen Jahr). Übersicht, Monatsvergleich, Umsatzanalyse und Steuerberater-Zeitraum ergeben je Monat dieselbe Summe, auch wenn der Server in einer anderen Uhrzone läuft (`tests/monatswechsel.test.js`).
- **Behoben:** Der letzte Tag des Monats hing an der Uhrzone des Geräts. Östlich von Deutschland (Griechenland, Türkei) endete der Dezember am 30., die Rechnungen vom 31. fehlten in DATEV-Export, Rechnungsliste und Kooperation. Jetzt rechnet `src/lib/monat.js` nur mit Text. Auch Vormonat, nächste HU, Jahr im CSV-Export und die Umsatzfrage an den Assistenten.
- **CRM Pro und Leistungsrentabilität** blieben ab 1.000 Rechnungen ohne Erklärung leer. Sie rechnen jetzt bis 20.000. In der Nachkalkulation ist der Hinweis „möglicherweise begrenzt“ weg, denn es wird seit Längerem alles geladen.

## Stand 528 – Drucken
- `src/lib/pdftext.js` für alle PDFs: `san` ersetzt fremde Buchstaben lesbar (Doğan → Dogan statt Do?an), `umbrechen`, `passend` (erst kleiner, dann …). Passt alles, bleibt die Rechnung Byte für Byte gleich.
- Lange Namen laufen nicht mehr in Infoblock und Fußzeile, Reifenetiketten bleiben auf dem Etikett, das Annahmeprotokoll kürzt nichts mehr, lange Mahnungen bekommen eine zweite Seite.
- `@media print`: ohne Menü, Knöpfe und Demoleiste, immer hell, offener Dialog allein und ganz.
- `tests/druck.test.js` misst jede gedruckte Zeile. Archivierte Originale bleiben unberührt.

## Stand 527 – GitHub prüft gleichzeitig
- Die Prüfung brach nach 26 Minuten ab, ohne dass ein Test rot war: Alles lief nacheinander. Demo (zwei Teile) und Praxistests laufen jetzt als eigene Aufträge nebeneinander. Es entfällt kein Test.

## Stand 526 – Eine Suche, jede Schreibweise
- `src/lib/suchtext.js` gilt für alle Suchfelder: `passt(suchtext, felder)` in Listen, `sucheIn(...)` für Abfragen. Neue Suchfelder bitte damit bauen.
- Kennzeichen, Artikel- und Belegnummern mit und ohne Trennzeichen, Müller = Mueller, Telefon mit 0, +49 oder 0049, mehrere Wörter in beliebiger Reihenfolge („Huber Rosenheim“).
- Abfragen holen grob bis zu 200 Treffer, `passt` prüft danach genau. Datenbank unverändert.

## Stand 525 – Planungsrechner nachgerechnet
- 17 Beispiele von Hand gerechnet und als Test festgehalten (`tests/nachgerechnet.test.js`); alle Formeln stimmten.
- Fehler gefunden: Ging eine Teilung genau auf, zählten Break-even, Personal- und Platzbedarf manchmal eins zu viel. `aufrunden` (src/lib/aufrunden.js) statt `Math.ceil`, auch bei Restziel-Stunden und Wartungsdatum.

## Stand 524 – Zwei Geräte gleichzeitig
- `useAendern` (nur geänderte Felder, Rückfrage bei Streit) gilt jetzt auch für Pakete, Dokumentvorlagen, Unfalldokumente, DATEV, Termin-Einstellungen, Leistungen und Bühnen, Aktionstage und deren Kalkulation, Datenschutz-Vorgänge und -Angaben, Impressum/Widerruf sowie Einzelfelder in Rechnungsentwurf, Wareneingang und Positionen.
- Firmendaten werden beim Start geladen: Ein Gerät, das seit gestern offen war, schrieb vorher seine alten Werte mit zurück.
- Paketpositionen werden im Ganzen ersetzt, deshalb eigener Vergleich davor. Bestellungen wechseln den Status nur vom angezeigten Stand aus.
- Ohne Rückfrage bleibt es bei Schaltern und beim Verschieben (Termin, Bühne, Ticket): Es gilt, was zuletzt kam.

## Stand 523 – Zurück-Taste
- Zurück (Android-Taste, Wischen am iPhone, Browser-Pfeil) verließ bei offenem Fenster die ganze Seite. Jetzt schließt es zuerst das oberste Fenster, genau wie ✕. Gilt für alle `Modal`, die Suche und das Menü „Mehr“.
- `src/useZurueck.js` legt beim Öffnen einen Merker in den Verlauf. Beim Schließen wird bewusst kein `history.back()` ausgelöst, weil es einen Seitenwechsel nach dem Speichern rückgängig machen könnte. Neue Fenster ohne `Modal`: `useZurueck(schliessen, offen)` aufrufen.

## Stand 522 – Datum und Uhrzeit
- Geprüft: Mitternacht, Monatsende, Schaltjahr, Kalenderwoche 53 und beide Zeitumstellungen (`tests/tagwechsel.test.js`). Die Datenbank rechnet seit 090 in deutscher Zeit.
- Blieb ein Tablet über Nacht an, zeigten Plan und Startseite morgens noch gestern. `src/useTagWechsel.js` baut die reinen Übersichten nach Mitternacht neu auf, aber nur nach einer Minute Ruhe, ohne offenes Fenster und ohne getippten Text.
- HU: Am Fälligkeitstag selbst hieß es schon „war fällig“ und stand rot. „Gestern“ in Neues stimmt auch am Abend der Zeitumstellung.

## Stand 521 – Breite Geräteschrift
- Stand 518 war auf GitHub rot: Mit der breiteren Schrift dort ragte „Rechnungen“ in der unteren Leiste über seine Spalte. Die Spalten wachsen jetzt mit dem Wort. Große Knöpfe am Handy trennen lange Wörter (Check-in „Fahrzeugschein“), der Rundgang steht bei großer Schrift zweispaltig.
- Der Test erzwingt nun eine breite Schrift (Verdana/DejaVu), damit so etwas schon hier auffällt.

## Stand 520 – Zahlen überall gleich lesen
- In den Planungsrechnern machte `<input type="number">` aus „12,50“ still 1250 (gemessen in Chromium mit de-DE und en-US). 35 Stellen in 23 Dateien nutzen jetzt `src/ZahlEin.jsx`: gleiche Regeln wie `zahlLesen`, unlesbare oder mehrdeutige Eingaben („1.200“) melden sich am Feld. Ganze Zahlen wie Jahr, Minuten und Punkte bleiben `type="number"`.
- Retouren und Smart Office verstehen „1.234,56 €“. Der km-Stand am Leihwagen läuft über `kmLesen`: „45000,5“ wurde dort zu 450005.
- Für neue Felder: speichern über `clean`/`zahlLesen`, rechnen mit `ZahlEin`.

## Stand 519 – Zweimal schnell getippt
- Rund 45 Knöpfe hatten beim Speichern keine Sperre. Gegenprobe mit langsamem Netz: drei Tipps auf „angerufen“ ergaben drei Einträge. Jetzt einer.
- Der Schutz sitzt zentral in `useAction` (`src/lib/doppelt.js`): Derselbe Knopf löst nichts Zweites aus, solange er arbeitet und bis 600 ms nach dem Tipp. Nach Fehler oder Abbruch ist er sofort wieder frei. Ausgenommen mit `data-mehrfach`: „Teile zuordnen“ (jeder Tipp ein Stück) und das Zählen in der Inventur.
- Im Auftrag wird aus „Arbeit beginnen“ derselbe Knopf „Fertig“. Ein Doppeltipp übersprang dort einen Schritt, auch das ist jetzt gesperrt.
- Ticket, dessen Laden abbricht: Meldung mit Knopf statt „gibt es nicht“.

## Stand 518 – Große Schrift
- Die Grundschrift stand fest auf 15 px. Wer im Browser größere Schrift einstellt, bekam sie nicht. Jetzt 93,75 %: bei normaler Einstellung weiter 15 px, sonst wächst alles mit.
- 42 Ansichten bei 100, 130 und 200 % auf 390 px gemessen (Browser-Einstellung nachgestellt über `Page.setFontSizes`). Block `@media (max-width: 19em)` in `styles.css` greift nur bei großer Schrift: große Knöpfe untereinander, Abzeichen und Knöpfe brechen um, die untere Leiste passt weiter in eine Zeile.

## Stand 517 – Zeilen und Karten mit der Tastatur
- In der laufenden App auf 42 Ansichten nach allem gesucht, was nur auf Klick reagiert. Tabellenzeilen gingen schon mit Tab und Enter. Lücke war „Teile zuordnen“: Enter wählt jetzt das Teil und springt zum passenden Auftrag, Enter ordnet zu. Leertaste und Pfeile gehen dort ebenfalls.
- Die markierte Zeile und Datums- und Zeitfelder zeigen jetzt deutlich, dass sie den Fokus haben.

## Stand 516 – Dialoge mit der Tastatur
- `useFokus` (`src/useFokus.js`) für alle Dialoge, die Suche und die „Mehr“-Seite: Der Fokus springt hinein, Tab bleibt drin, beim Schließen geht es zurück zum Knopf davor. Wartet der Knopf noch aufs Speichern, wird kurz nachgefasst. Am Handy klappt dabei keine Bildschirmtastatur auf.
- Vorschläge im Suchfeld (Kunde, Artikel) lassen sich mit Pfeiltasten und Enter wählen, vorher ging das nur mit der Maus. Behoben: Beim schnellen Zurückkehren ins Feld schloss sich die Liste mitten im Tippen.

## Stand 515 – Abgebrochenes Laden
- Netz auf 42 Ansichten beim Öffnen gekappt. Fast alle zeigten „Fehler: TypeError: Failed to fetch“ ohne Knopf. Jetzt steht dort eine deutsche Meldung mit „Erneut versuchen“ (`Loading` und `NeuVersuchen` in `ui.jsx`). Kommt das Netz zurück, lädt die Seite von selbst.
- Keine falsche Entwarnung mehr: Reifenhotel, Artikel und Stempeluhr zeigen „–“ statt Null, solange nichts geladen ist. Ein nicht geladener Chat sieht nicht mehr leer aus. Test E13.

## Stand 514 – Sehr lange Namen und Texte
- Gemessen mit einem 80 Zeichen langen Wort als Firma, Straße, Fahrzeug, Artikel, Teil, Bühne und Kundenwunsch: 42 Ansichten, 360 und 1280 px. Dreizehn wurden am Handy zu breit, vier liefen auch am Rechner aus der Karte.
- Lange Wörter brechen jetzt um. Datum, Uhrzeit und Abzeichen in den Terminlisten bleiben am Stück. Test E12 hält das fest.

## Stand 513 – Ansicht für Mitarbeiter ohne Zusatzrechte
- 32 Ansichten als Mitarbeiter ohne Rechte durchgeklickt. Die Sperren in der Datenbank halten alle. Einige Knöpfe führten aber auf gesperrte Seiten oder wurden erst beim Speichern abgelehnt.
- Ohne passendes Recht weg: Wareneingang und Inventur in der Halle, „Bestellungen prüfen“ im Leitstand, „Dokumente“ im Mobil-Cockpit, der Lieferanten-Hinweis im Auftrag, „Buchung einrichten“, Aktionstage anlegen und ändern, Geldfragen im Chat, gesperrte Einträge in „Heute zu tun“.

## Stand 512 – Leere Seiten sagen, wie es weitergeht
- Mit leerem Betrieb alle 34 Seiten angesehen. Kunden, Aufträge, Rechnungen, Artikel, Lieferanten, Wareneingang, Reifenhotel und Leihwagen-Verträge zeigten nur „Keine Einträge“. Jetzt steht dort der nächste Schritt.
- Findet nur die Suche oder der Filter nichts, steht genau das da.

## Stand 511 – Großer Betrieb durchgemessen
- Echte App im Praxis-Nachbau mit 600 Kunden, 651 Fahrzeugen, 1.500 Aufträgen und 851 Rechnungen, 36 Ansichten am Handy: jede unter 0,4 s, mit 150 ms Verzögerung je Abfrage unter 0,9 s. Gemessen auf dem Entwicklungsrechner, nicht übers Internet.
- Artikel fragt bei genau 100 Zeilen doppelt: gewollt, `seiten.js` prüft nach, ob die Antwort abgeschnitten war.
- „Kunden binden“ war dabei am Handy 33.000 px lang. Je Gruppe stehen jetzt erst 15 Kunden da, der Rest kommt auf Knopfdruck. „Alle mit Einwilligung“ wählt weiter die ganze Gruppe.

## Stand 510 – Lesbarkeit in allen Skins nachgemessen
- 50 Ansichten (Seiten, Akten, Dialoge) am PC und am Handy in 18 Fassungen gemessen: keine Schrift unter dem Mindestkontrast (WCAG AA). An den Farben war nichts zu ändern.
- GitHub war bei Stand 507 rot: Die Schrift ist dort breiter, meine Grenze für die Zeilenhöhe war um 2 px zu knapp. Grenze angepasst, alle Handy-Tests auch mit breiter Schrift geprüft.
- `skins.spec.js` prüft jetzt auch die Handy-Ansicht und die durchscheinende untere Leiste, die axe nicht beurteilen kann.

## Stand 509 – Dialoge am Handy
- 40 Dialoge der Demo bei 360 × 640 px geöffnet und gemessen: keiner zu breit, jede Knopfleiste sichtbar, keine zu kleine Tippfläche.
- Titel und ✕ bleiben beim Rollen stehen, die Seite dahinter rollt nicht mit, die Höhe richtet sich nach der sichtbaren Fläche (`dvh`, Adressleiste am iPhone).
- Liegen zwei Dialoge übereinander, schließt Esc nur den obersten.

## Stand 508 – Tippflächen am Handy und Tablet
- Knöpfe, Felder, Reiter und Ankreuzfelder sind am Handy und auf Geräten mit Fingerbedienung in der Regel mindestens 44 px hoch. Mit Maus am PC bleibt alles wie bisher.
- Textknöpfe sehen gleich aus, reagieren aber auch knapp daneben (`.link::after`). Ein Test prüft, dass sie die Mitte ihres Nachbarn nicht verdecken.
- Stempeluhr: Die Spalte mit dem Auto wird am Handy nicht mehr zusammengedrückt. Buchungszeiten bleiben im Kartenrand.

## Stand 507 – Artikel und Speisekarte am Handy
- Drei Zeilen je Artikel statt sieben: Name und Bestand, Nummer mit Lagerplatz, EK und VK. Der Lagerknopf bleibt direkt erreichbar.
- Speisekarte: Nummer, Name und Preis zuerst, Inhalt und Wareneinsatz darunter.

## Stand 506 – Ältere Einträge erreichbar
- Mahnschreiben, Bestellungen und gesendete Nachrichten: „Ältere laden“ wie schon bei Aufträgen und Rechnungen.
- Tickets: Erledigte zeigen weiter die letzten 14 Tage, ein Knopf holt die älteren dazu. Danach findet sie auch die Suche.

## Stand 505 – Keine Liste hört mehr still auf
- Aktionen an Kunden, Hinweise der Datenübernahme, Kundenwert, Kundensegmente, Smart Office und Nachkalkulation hörten nach 20 oder 50 Einträgen auf. Jetzt nennt ein Knopf den Rest und zeigt ihn.
- Baustein dafür: `Stueckweise` in `src/ui.jsx`, für Tabellen `kurz={n}`.

## Stand 504 – Übersicht kürzer und ehrlicher
- „Heute zu tun“ zeigt die sechs dringendsten Punkte, die Listen darunter vier Zeilen. Ein Knopf nennt, wie viele noch kommen, und zeigt sie an Ort und Stelle.
- Vorher hörten die Listen nach acht Zeilen ohne Hinweis auf. Reihenfolge und eigene Anordnung der Bausteine sind unverändert.

## Stand 503 – Weniger Wartezeit beim Laden
- Check-in, Leihvertrag, Leihwagen am Auftrag, Rechnungsprüfung und die Auswertungen mit Vorjahr holen ihre Daten gleichzeitig statt nacheinander.
- `gemeinsam()` (`src/lib/gemeinsam.js`): Fragen mehrere Karten gleichzeitig dasselbe, geht nur eine Anfrage hinaus. Genutzt für `cockpit_monate`, das acht Karten im Unternehmer-Cockpit brauchen. Nichts wird zwischengespeichert.
- Bewusst nicht angefasst: Rechnung und DATEV-Export, weil dort die Reihenfolge zur Prüfung gehört.

## Stand 502 – Nachkalkulation und Steuerberater am Handy
- Kompakte Karten statt sieben beschrifteter Zeilen je Eintrag. `Table` kennt jetzt `kurz={n}`: erst n Zeilen, der Rest auf Knopfdruck (die Summen darüber rechnen immer mit allen).
- Ankreuzfelder schrumpfen neben langem Text nicht mehr (`.field.check input`).
- Der DATEV-Export selbst ist unverändert.

## Stand 501 – Einstellungen am Handy in Bereichen
- Sechs Bereiche zum Aufklappen (`Bereich` in `Einstellungen.jsx`), am PC steht weiter alles offen. Der Inhalt bleibt eingehängt, Eingaben gehen beim Zuklappen nicht verloren.
- Links aus anderen Seiten öffnen gleich den richtigen Bereich: `/einstellungen?b=firma|planung|geraet|kunden|sicherheit|pruefung`.
- Änderungsprotokoll zeigt zuerst 10 Einträge, der Rest kommt auf Knopfdruck.

## Stand 500 – Plan für den Skin „Cupertino“
- `CUPERTINO-PLAN.md` mit Schritten, betroffenen Dateien, Risiken und drei offenen Entscheidungen. Kein App-Code geändert.

## Stand 499 – Leitstand lädt schnell
- Zugeklappte Auswertungen holen ihre Daten erst beim ersten Aufklappen (`Klappe`), danach bleiben sie bestehen.
- Die Abfragen des Leitstands laufen gleichzeitig statt nacheinander: drei Runden statt zwölf. Ergebnis und Verhalten bei Teilausfällen sind gleich.

## Stand 498 – Lange Listen kurz
- Alle Seiten mit dem Demo-Bestand gemessen: Laden unter 0,2 s (Leitstand 2 s), aber Listen bis 50.000 px am Handy.
- `Table` zeigt bei Übersichten (`onRow`, ohne `art` und `foot`) erst 30 Zeilen, dann je 50 mehr (`MehrZeigen` in ui.jsx, die Restzahl steht am Knopf). Suche, Filter und Summen rechnen weiter über alle geladenen Zeilen. Positionen und Listen zum Ausfüllen sind immer vollständig.
- „Teile zuordnen“: 20 Teile, 30 Aufträge. Der Auftrag mit passender Fahrgestellnummer steht immer da.
- Reifenhotel: erst drei Verkaufsvorschläge, dann die Liste. Am Handy kompakte Karten. Nummer und Felge stehen beim Öffnen des Eintrags.

## Stand 497 – Was bringen Kleinigkeiten und Mehraufwand?
- „Speisekarte & Pakete“ zeigt je Monat (sechs Monate) Netto, Stunden und Anteil der Rechnungen, dazu die einzelnen Arbeiten. Nur mit dem Recht „Rechnungen“, nur lesend, keine Migration.
- `src/lib/zusatzertrag.js` ordnet Rechnungszeilen über den Text der Karte zu, denn Positionen kennen ihr Paket nicht. Texte, die auch bei normalen Arbeiten vorkommen, zählen nicht. Stornos heben sich auf.
- Demo v44: Jede dritte Rechnung der Historie trägt eine Kleinigkeit oder einen Mehraufwand.

## Stand 496 – Safari-Test auf GitHub robuster
- Der Lauf zu Stand 493 war rot, weil der Download des Testbrowsers 8 Minuten hing. Browser und Systempakete werden jetzt getrennt geladen, je bis zu drei Versuche. Die Tests selbst sind unverändert.

## Stand 495 – Check-in am Handy kürzer
- Durchsicht: ein Bereich nach dem anderen (`.pruef-titel`). „Rest geprüft“ schließt den Bereich und öffnet den nächsten. Mängel stehen in der Überschrift und unter „Aufgefallen“.
- Warnleuchten klappen erst auf, wenn eine an ist. Leere Fotorahmen entfallen am Handy, die Fotoknöpfe bleiben.
- Pakete: nur Gruppe „arbeit“, erst sechs, der Rest auf Knopfdruck. Mehraufwand und Kleinigkeiten bucht die Werkstatt über „Scannen“. Ohne Migration 099 (keine Spalte `gruppe`) erscheinen wie bisher alle Pakete.

## Stand 494 – Kunde und Rechnung am Handy
- Kundenakte am Handy mit drei Reitern: Akte, Technik, Nachrichten (`.auftrag-reiter.drei`, `.ab-akte/.ab-technik/.ab-nachrichten`). Am PC unverändert alles untereinander. Telefonnummern lassen sich antippen.
- Festgeschriebene Positionen am Handy in zwei Zeilen (`.positionen-liste.fest`). Reine Darstellung, keine Beträge geändert.
- Behoben: In der Auftragstafel rutschten die Karten nach, sobald die Bühnen geladen waren. Wer schnell zugriff, konnte das falsche Auto anheben. Die Tafel erscheint jetzt erst vollständig.

## Stand 493 – Karten mit der Tastatur verschieben
- Gilt für jede Karte mit Klasse `ziehbar` (Terminplan, Tafel, Halle, Leitstand, Tickets): Leertaste hebt an, Pfeile oder Tab wählen das Ziel, im Stundenraster ändern hoch und runter die Uhrzeit, Enter legt ab, Esc bricht ab. Enter ohne Anheben öffnet wie bisher.
- `src/lib/tastenzug.js`: Zielwahl, Ansage für Vorleseprogramme, Fokus folgt der Karte. Abgelegt wird über dieselbe Funktion wie mit der Maus, also mit Rückgängig.

## Stand 492 – Preise einheitlich
- `preisFeld` (lib/zahl.js): Preisfelder in Positionen, Wareneingang und HU-Abrechnung zeigen mindestens zwei Nachkommastellen. Nur Anzeige: gespeicherte Werte und Rechnungen sind unverändert, genauere Preise werden nicht gerundet.

## Stand 491 – Leitstand kurz und geordnet
- Reihenfolge: Kennzahlen, Bühnenplan, Aufträge, Hinweise, Aufgaben, Material. Workflow-Cockpit, Szenarien, Assistenz und Wochenkapazität sind Klappen darunter. Nichts entfernt.
- `KurzListe.jsx`: zeigt den Anfang, der Rest kommt mit „Alle N … zeigen“.

## Stand 490 – Bühnenplan im Leitstand
- `HofPlan.jsx`: Bühnen und „Auf dem Hof ohne Bühne“ zum Ziehen, mit Rückgängig. Aus der Halle herausgelöst, jetzt auch im Leitstand. Änderungen daran wirken an beiden Stellen.

## Stand 489 – Erinnerung an Kleinigkeiten beim Fertigmelden
- `ZusatzHinweis`: Auftrag fertig, aber nichts aus „Erschwerter Aufwand“ oder „Kleinigkeiten“ aufgeschrieben → Hinweis mit „Nachtragen“ und „Nein, passt“ (gemerkt bis zum Schließen des Fensters). Büro und Halle. Hält Rechnung und Übergabe nicht auf.

## Stand 488 – Scannen in der Halle versteht Bühne und Speisekarte
- „Scannen“ in der Halle: Aufkleber der Bühne öffnet das Auto dort, Nummern gehen an das aktuelle Auto. Im Hallen-Auftrag nimmt „Teil oder Arbeit scannen“ auch Kartennummern (`S-12`).
- `NACHTPLAN.md`: Regeln, offene Schritte und Rückkehrpunkte (`stand-NNN` als git-Tag).

## Stand 487 – Speisekarte und Scannen
- **Speisekarte = Pakete mit Nummer** (`paket.nr` 1–999, `paket.gruppe`), Migration `099_speisekarte.sql`. Vorschläge in `src/lib/speisekarte.js`, übernehmbar unter „Speisekarte & Pakete“.
- **Zuordnung ohne geöffneten Auftrag:** Aufkleber an der Bühne (`B-…`, das Auto kommt aus dem Bühnenplan), Strichcode auf dem Annahmeblatt (`AU-…`), Kennzeichen, Antippen; sonst das Auto, an dem man eingestempelt ist. Ein gescanntes Auto gilt 5 Minuten nach dem letzten Scan. Ohne Auto werden Scans gemerkt.
- `src/ScanAnbieter.jsx` erkennt Handscanner auf jeder Seite an der Tippgeschwindigkeit (nicht in Eingabefeldern). `S-12` Nummer, `X-WEG` zurücknehmen, `X-ENDE` Auto fertig, `X-PROBE-YZ` prüft die Tastatureinstellung. Alles andere: EAN, Artikel- oder Herstellernummer aus dem Lager.
- `scan_buchen` ist wiederholungssicher (Buchungsnummer vom Gerät, geht auch ohne Netz), gleiche Einzelzeilen erhöhen die Menge. Verlauf 90 Tage.
- Druck: `src/lib/speisekarte-pdf.js`, Strichcode 128 selbst gezeichnet (`src/lib/code128.js`, im Test mit ZXing gegengelesen).
- „War noch was?“ (`src/ZusatzKarte.jsx`) im Auftrag und in der Halle.
- Mit echtem Handscanner noch nicht erprobt. Demo-Stand v43.

## Stand 486 – Bühnenplan, sichtbares Ziehen, Auftrag am Handy, Einkaufspreise
- **Ziehen sieht man:** `src/lib/zugbild.js` hebt ein Abbild der Karte an (hängt am Zeiger, nie selbst Ziel), das Original bleibt blass. Ohne gültiges Ziel oder mit Escape gleitet die Karte zurück. Zeilengriffe und sehr große Bausteine behalten das kleine Schild.
- **Terminplan:** Ansicht „Bühnen“ (früher „Tag“) ist auf jedem Gerät die erste. `src/Zeitraster.jsx` ist das gemeinsame Stundenraster: Spalten = Bühnen oder Wochentage, gestrichelte Vorschau mit Uhrzeit, gleichzeitige Termine nebeneinander (`bahnen`). In der Woche gilt Tag **und** Uhrzeit der Ablagestelle; im Monat und in der Agenda fragt die App nach der Uhrzeit. Knöpfe je Bühne filtern und sind Ziele. Online-Anfragen lassen sich in den Plan ziehen (mit Rückfrage).
- **Bühnen auch in Halle, Übersicht und Auftragstafel:** `src/BuehnenBrett.jsx`, Autos daraufziehen, mit Rückgängig.
- **Positionen:** Spalte EK (leer = unbekannt), Ertrag je Zeile, „EK ausblenden“ je Gerät. Das blendet nur die Anzeige aus und ist kein Zugriffsschutz. Unter 1040 px Kartenbreite zwei Zeilen je Position statt abgeschnittener Tabelle.
- **Auftrag am Handy:** Kurzkopf und Reiter Arbeit, Auto & Kunde, Teile, Fotos & Chat; am Computer unverändert untereinander.
- Keine Migration. Demo-Stand v42; „heute“ in den Demo-Daten ist der deutsche Tag.

## Stand 485 – Stempeluhr und „Wer arbeitet gerade“
- **Seite `/stempeluhr`** (`src/pages/Stempeluhr.jsx`): ein Tipp aufs Auto stempelt ein, beim Wechsel endet die vorige Zeit. Einstempeln setzt „Angenommen“ auf „In Arbeit“. Geht auch ohne Netz.
- **Leiste auf jeder Seite** (`StempelLeiste` in `src/Stempel.jsx`), solange die eigene Uhr läuft. Nach 10 Stunden fragt „Ausstempeln“ nach dem Feierabend, statt die Nacht mitzuzählen.
- **Chef:** Baustein `stempel` „Wer arbeitet gerade“ auf der Übersicht, Namen auf den Karten der Tafel, Kollegen ausstempeln. Recht `chef` kommt aus `zugang_ich().chef` (`src/lib/rechte.js`).
- **Migration 098:** eine laufende Uhr je Mechaniker und Auftrag (vorher je Auftrag), Start und Stopp nur für die eigene, Name kommt vom Konto, `stempel_liste()` nennt Kollegen nur dem Chef. Die Tabelle `auftrag_zeit` selbst ist für alle Mitarbeiterkonten lesbar (Arbeitszeit im Auftrag).
- Gemeinsamer Stand `src/useStempel.js`: alle 30 Sekunden und nach jedem `zeit_*`-Aufruf.
- Das ist Auftragszeit für Nachkalkulation und Überblick, keine Arbeitszeiterfassung mit Kommen, Gehen und Pausen.
- Tests: `tests/stempel.test.js`, `test_098.sql`, `tests/e2e/ziehen.spec.js`.

## Stand 484 – Autos der Woche: alles auf einen Blick
- **Zielgröße (Vorgabe des Nutzers):** Ein Betrieb hat etwa 15 Autos in 7 Tagen (4 auf dem Hof, 5–6 kommen, 3–4 brauchen ein Angebot) und 500–600 Autos im Stamm. Danach richten sich Ansichten und Demo-Daten.
- **Übersicht, erster Baustein „Autos der Woche“** und Aufträge → Tafel: vier Spalten „Braucht Angebot“, „Kommt bald“, „Auf dem Hof“, „Fertig“ (`src/lib/autos.js`, `src/AuftragsTafel.jsx`). Termine nach mehr als 7 Tagen sind eingeklappt, Aufträge ohne Auto stehen nur in der Liste. Ersetzt die Status-Spalten aus Stand 483.
- **Angebot** (`src/Angebot.jsx`): Auftrag anlegen mit „Kunde braucht zuerst ein Angebot“, Positionen eintragen, Kostenvoranschlag als PDF (`rechnungPdf` mit `typ: 'angebot'`) ansehen oder mailen, Antwort eintragen.
- **Migration 097:** `auftrag.angebot`, `angebot_am`, `da_seit` und Versandart `angebot`. Zuerst einspielen, dann die neue App hochladen.
- „Auf dem Hof“ heißt `da_seit`, unterschriebener Check-in oder „In Arbeit“. Ziehen auf den Hof setzt nur `da_seit`, die Arbeit beginnt erst am Auftrag.
- Kundenliste zeigt 50 statt 15 Kunden mit ihren Kennzeichen und lädt nach.
- Demo: rund 15 statt 38 offene Aufträge.
- Tests: `tests/autos.test.js`, `tests/ablauf.test.js`, `test_097.sql`, `tests/e2e/ziehen.spec.js`.

## Stand 483 – Ziehen und Ablegen überall, auch mit dem Finger
- `src/lib/ziehen.js` (`useZiehen`) ist jetzt der einzige Weg zum Ziehen. Das Browser-eigene `draggable` ist raus, es geht nicht mit dem Finger. Finger: 350 ms halten, an Griffen (`touch-action: none`) sofort. Escape bricht ab.
- **Terminplan:** Tag, Woche, Monat und Agenda. Das Schild zeigt Platz und Uhrzeit vor dem Loslassen. Im Tag: unteren Rand ziehen ändert die Dauer (Maus), Karte auf „Ohne Platz“ nimmt sie von der Bühne.
- **Aufträge → Tafel** (`src/AuftragsTafel.jsx`): Angenommen, In Arbeit, Fertig. Zurück aus „Fertig“ leert `fertig_am` und `benachrichtigt_am`. Die Arbeitszeit-Uhr startet hier absichtlich nicht (sonst liefe sie auf den Namen im Büro), angehalten wird sie.
- **Positionen** in Auftrag und Rechnungsentwurf am Griff umsortieren (`tauschFolge` + `pos_tauschen`), die Pfeile bleiben.
- **Dateien** vom Computer auf jede Seite mit Datei-Feld ziehen (`src/DateiAblage.jsx`, `src/lib/dateiziel.js`). Bei mehreren passenden Feldern wird nicht geraten. Daneben abgelegt öffnet der Browser die Datei nicht mehr.
- **Rückgängig** in der Meldung: `toast.ok({ text, zurueck })`, acht Sekunden, verschwindet beim Seitenwechsel.
- Tests: `tests/ziehen.test.js`, `tests/e2e/ziehen.spec.js` (auch echte Berührungen).

## Stand 482 – Zehn Skins zur Auswahl
- Einstellungen → Darstellung → Aussehen. Gilt je Gerät (`localStorage` `werkstatt-skin`), auch ohne das Recht „Einstellungen“.
- `src/lib/skins.js` (Name, Vorschau), `src/skins.css` (Farben, Formen), `src/SkinWahl.jsx`. Acht Skins haben eine helle und eine dunkle Fassung, „Nachtschicht“ und „Carbon Rot“ sind immer dunkel.
- `data-theme` ist jetzt immer gesetzt, auch bei „Automatisch“.
- Schrift und Symbole im Akzent nehmen `--accent-text`, nicht `--accent`: Sonst ist Signalgelb auf Weiß nicht lesbar.
- Neuer Skin: Eintrag in `skins.js`, Block in `skins.css`, bei „immer dunkel“ auch `index.html`. `tests/skins.test.js` und `tests/e2e/skins.spec.js` prüfen das (`SKINS_ALLE=1` für alle Seiten).
- Behoben: Schraubenschlüssel im Logo war auf der Startseite unsichtbar.

## Stand 481 – Der nächste Schritt ist immer klar
- `src/lib/ablauf.js`: Stand und nächster Schritt eines Auftrags (Annahme, Arbeit, Fertig, Rechnung, Bezahlt), getestet in `tests/ablauf.test.js`.
- Auftrag und zugehörige Rechnung zeigen dieselbe Leiste (`AblaufLeiste`). Der orange Knopf ist der nächste Schritt, alles andere bleibt erreichbar.
- Ist der offene Betrag nicht bekannt (Störung, kein Recht), steht dort nie „bezahlt“.
- Auftragsliste: Knöpfe „Annahme offen“, „In Arbeit“, „Abrechnen“ mit Anzahl.
- Rechnung und Auftrag sind gegenseitig verlinkt.

## Stand 480 – Oberfläche aufgeräumt
- Kennzeichen als Nummernschild in Aufträgen, Rechnung, Kunde, Check-in, Halle und Übersicht (`Kennzeichen`, `FahrzeugZelle` in `ui.jsx`).
- Handy: Tabellen ab vier Spalten ohne eigene `handy`-Anordnung werden automatisch zu beschrifteten Karten. Hauptaktion steht oben in voller Breite, seltene Aktionen stecken in `WeitereAktionen`.
- Knöpfe nutzen Linien-Symbole aus `Icon.jsx` statt Emojis.
- Skonto-Wächter zeigt zuerst, was noch geht. Verpasste Fristen auf Knopfdruck.
- Einstellungen: Grundangaben als eine Zeile statt Liste.
- Der iPhone-Test prüft, dass keine Liste rechts abgeschnitten ist.

## Stand 479 – Sicherheits-Check
- **Einstellungen → Zugänge → Sicherheits-Check** (nur Chefs): Zwei-Faktor, Vorprüfung, Sicherungen, zu weite Rechte, vergessene Konten. Was nicht lesbar ist, gilt als offen.
- **`tests/leck.test.js`:** Legt Belege mit auffälligen Beträgen an und sucht sie als Mitarbeiter ohne Rechte und als Fremder in allen Tabellen, Ansichten und Funktionen. Neue Umwege fallen damit von selbst auf. Bekannte Ausnahme: Portal-Link eines Kunden.

## Stand 478 – Rechte frei belegen
- **Migration 096:** Sieben Rechte je Mitarbeiter, Chefs dürfen immer alles. Lesen über einschränkende Zeilenregeln (Rechnungen, Zahlungen, Mahnungen, Bank, Rechnungs-PDFs), Schreiben über Auslöser mit verständlicher Meldung.
- Funktionen mit erhöhten Rechten prüfen selbst (`werkstatt_intern.recht_noetig`). Schutzprüfungen, die Rechnungen lesen, laufen auch für Konten ohne Rechnungsrecht (`auftrag_berechnet`).
- **Neue Tabelle oder Funktion mit Geld?** Regel bzw. `recht_noetig` ergänzen und in `test_096.sql` aufnehmen.
- **App:** Menü, Übersicht, Einstellungen und Knöpfe richten sich nach den Rechten (`src/lib/rechte.js`). Statt „0 €“ fehlt der Baustein.
- **Geschwindigkeit:** langsame Starts unter App-Fehler, Obergrenze für das Startpaket.
- Tests: `test_096.sql`, `rechte.test.js`, Praxisfall E10.

## Stand 477 – Checkliste vor dem Echtbetrieb
- **[CHECKLISTE.md](CHECKLISTE.md):** 40 übliche Punkte mit Stand und dem, was nur der Betrieb selbst erledigen kann.
- **Passwort:** „Zugang vergessen?“ auf der Anmeldeseite, „Passwort ändern“ in den Einstellungen (mindestens 12 Zeichen, nur nach Bestätigung). Danach sind alle anderen Geräte abgemeldet.
- **App-Fehler (Migration 095):** Abstürze landen gezählt beim Chef. Die Datenbank entfernt vorher Namen in Anführungszeichen, Kennzeichen, FIN, Nummern und E-Mails. Ein Absturz betrifft nur noch die eine Seite.
- **KI-Belege:** Wiederholung und Ersatzmodell bei Überlastung, abgeschnittene Antworten werden verworfen, aus der Antwort kommen nur erwartete Felder.
- **Barrierefreiheit:** Kontraste in Hell und Dunkel, Beschriftungen, Tabellenzeilen per Tastatur. Automatisch geprüft (axe, WCAG 2.1 AA).
- **Start:** PDF-Bausteine laden erst bei Bedarf, das Startpaket ist rund 450 kB kleiner. Feste Dateien bleiben im Browser-Speicher.
- Falsche Links zeigen „Seite nicht gefunden“. App und Demo sind für Suchmaschinen gesperrt.
- Tests: `ki`, `fehlerprotokoll`, `test_095.sql`, `barrierefrei`, `geraete` (iPhone), Praxisfälle E8 und E9.

## Stand 476 – Steuerberater-Paket stimmt und geht nicht unter

- **PDF-Archiv nach Abbruch:** Riss das Netz zwischen Ablegen und Vermerken eines Rechnungs-PDFs ab, ließ sich diese Rechnung nicht mehr öffnen, mailen oder exportieren. Jetzt wird die abgelegte Datei übernommen, aber nur, wenn sie Byte für Byte passt (`archivAblegen`). Ein abweichendes PDF wird gemeldet, nie überschrieben.
- **DATEV-Export:** Vor dem Herunterladen wird neu geladen. Hat sich seit dem Öffnen etwas geändert (neue Rechnung, Export am anderen Gerät), kommt ein Hinweis statt eines veralteten Pakets. Der Export wird vermerkt, bevor die Datei herausgeht.
- **Lieferantenrechnungen mit mehreren Steuersätzen:** Maßgeblich ist der Belegbetrag, bis 5 Cent Rundung werden ausgeglichen, größere Abweichungen gemeldet statt falsch gebucht. Belege ohne Positionen werden gemeldet statt still weggelassen. Kleinunternehmer: Wareneingang ohne Vorsteuer.
- **Ausgangsrechnungen:** Passt die Steueraufteilung nicht zur Rechnungssumme, wird gewarnt statt gebucht. Umlaute aus zwei Zeichen (Mac) kommen richtig an.
- **Fortgesetzter Check-in:** Wurde das Fahrzeug inzwischen gelöscht oder hat der Halter gewechselt, sagt es die App beim Weitermachen und übernimmt den neuen Halter. Verweise auf Gelöschtes werden überall auf Deutsch gemeldet.
- **Demo:** Um den 23.12. scheiterte der Aufbau manchmal an zufälligen Inventur-Fehlmengen, die Demo lief dann ohne Speichern. Die Fehlmengen zählen jetzt bei der Bestellrechnung mit.
- Tests: `tests/datev.test.js`, `tests/pdf-archiv.test.js`, `tests/demo-daten.test.js`, Praxisfälle E6 und E7; Gegenprobe ohne Schutz schlägt fehl.

## Stand 475 – Überall derselbe Cent
- **Rundung:** Etwa eine von tausend Positionen zeigte im Entwurf einen Cent anders als die festgeschriebene Rechnung. `positionNetto()` rechnet jetzt in ganzen Zahlen, `round2()` rundet wie die Datenbank. Freigaben, Pakete und Durchsicht nutzen dieselbe Funktion. Festgeschriebene Rechnungen waren und sind richtig, sie rechnet die Datenbank.
- **E-Rechnung mit Rabatt:** Einzelpreis und Nachlass bis 8 Stellen, damit Menge × Preis genau die Zeile ergibt (strenge Prüfprogramme lehnten sonst große Mengen ab).
- **Mahnung:** Verzugstage und Frist zählen Kalendertage. Von Winter- auf Sommerzeit fehlte bisher ein Zinstag.
- `tests/cent.test.js` vergleicht 60 Zufallsrechnungen in Anzeige, Datenbank und E-Rechnung.

## Stand 474 – „1.200“ wird nicht mehr still zu 1,20 €
- **`src/lib/zahl.js`** liest alle eingetippten Zahlen: „1.234,56“ geht, „1.200“ wird nachgefragt (1200 oder 1,2?), Unlesbares wird gemeldet. Vorher speicherte die App 1,20 €, in Paketen und Aktionstagen fiel „1.234,56“ still weg. Bei km trennt der Punkt immer Tausender. Ein Test verbietet eigene Umwandlungen in den Seiten.
- **Bestellungen:** Eine Menge ab 1000 wurde schon beim Durchklicken des Feldes durch 1000 geteilt. Im Vorschlag lässt sich jetzt auch 0,5 eintippen.
- **HU-Abrechnung:** Durchklicken des EK-Feldes überschreibt keinen von Hand gesetzten VK mehr.
- **Abbruch auf halbem Weg:** Neues Paket, Freigabe mit Foto und neuer Auftrag mit km-Stand lassen sich nach einer Störung einfach nochmal speichern, ohne Doppel.
- **Reifenangebot per WhatsApp:** Gilt nur noch als verschickt, wenn sich das Fenster öffnen ließ.
- Praxisfall E5.

## Stand 473 – Ein Gerät mit altem Stand überschreibt nichts mehr
- **Migration 094:** Gebuchte Bankzuordnung verschwindet nur über „Zuordnung aufheben“; zwei Umsätze gleichzeitig auf dieselbe Rechnung werden abgelehnt. Bestätigte Anfragen, gelieferte Bestellungen und übernommene Belege bleiben, wie sie sind. Ein gelöschter Wareneingangs-Entwurf gibt seinen Beleg frei (Löschen ging bisher nicht).
- **`src/lib/treffer.js`** unter allen Abfragen: Ändern oder Löschen eines Eintrags (`id=eq.…`) ohne Treffer ist jetzt ein Fehler. Vorher stand „Gespeichert“ da, obwohl nichts geändert wurde. Mit `.select()` prüft der Aufrufer selbst.
- **Arbeitszeit-Uhr:** hält bei fertig, storniert und abgerechnet in der Datenbank an; ein Fehler beim Starten wird gemeldet. Eine gestartete Uhr hält nur noch die eigene andere Uhr an (nach Anmeldung), nicht die der Kollegen.
- Praxisfall E4.

## Stand 472 – Eine Störung sieht nicht mehr aus wie „nichts vorhanden“
- **`src/lib/ladefehler.js`:** `falls()` für wichtige Angaben (Ersatz nur, wenn die Migration fehlt, sonst Fehler), `mitLuecken()` für Nebenangaben (Seite geht weiter und nennt, was fehlt; Anzeige über `Luecken` in `ui.jsx`). Kein `.catch(() => [])` mehr für Daten, auf die sich jemand verlässt.
- **Kundenfreigabe (ernst):** Lud der Vertragsteil nicht, fehlte die Widerrufsbelehrung und der Kunde konnte trotzdem beauftragen. Jetzt erst nach „Nochmal laden“. Eine Netzstörung heißt nicht mehr „Link ungültig“.
- **Datenauskunft:** Widerrufe konnten still fehlen, jetzt gibt es dann keine Auskunft.
- **DATEV-Export:** Die Warnung vor doppeltem Export fällt nicht mehr still aus.
- **Übersicht, Terminplan, Suche, Auswahlfelder, Rechnungsversand, Auftrag stornieren** sagen, was nicht geladen oder geprüft werden konnte.
- Praxisfall E3.

## Stand 471 – Listen, die still abgeschnitten waren
- **Chat (ernst):** Geladen wurden die *ältesten* 300 Nachrichten. Ab der 301. wäre im Team- und Kundenchat keine neue mehr erschienen. Jetzt die neuesten 300. Scheitert das Senden, bleibt der getippte Text stehen. Ungelesenes wird in der Gesprächsliste immer angezeigt, egal wie alt.
- **Kundenbonus:** Suchfeld statt Auswahlliste, die nach 500 Kunden endete.
- **Leitstand:** fällige HU-Termine, Wartungsziele, offene Posten und Material vollständig (vorher höchstens 500 Fahrzeuge bzw. 1000 Zeilen), offene Aufträge bis 1000.
- **Lagercontrolling, Kundenwert, Leistungswert, CRM:** rechnen bis 20 000 Zeilen, vorher war bei 1000 Schluss.
- **Kundenakte, Dokumente, Posteingang, Bank:** „Ältere laden“.
- Sieben Knöpfe (neue Leistung, neuer Platz, Betriebsruhe, KI-Auslesen, Zuordnung lösen, Position verschieben) sind während des Speicherns gesperrt.
- Praxisfall E2.

## Stand 470 – Push nur an Mitarbeiter, Belege bleiben nicht liegen
- **Gefunden (Datenschutz):** Beim Sperren eines Kontos blieb das Handy als Push-Empfänger eingetragen und hätte weiter Kundennamen, Kennzeichen und Beträge bekommen. Betraf nur Installationen mit eingerichtetem Push.
- **Migration 093:** Jedes Gerät gehört fest zu einem Konto. Sperren oder „auf allen Geräten abmelden“ meldet es ab. `push-senden` fragt die Empfänger über `push_empfaenger()` ab (kein gelöschtes Konto, nichts während der Notsperre).
- **Automatisches Einordnen:** 15 liegengebliebene XML-Belege hätten alle neuen PDFs aufgehalten. Jetzt werden nur PDFs abgefragt, Inhalte einzeln geladen, nach 75 Sekunden kein neuer Beleg begonnen und parallel eingeordnete Belege übersprungen.
- KI-Dienst und Resend haben eine Zeitgrenze.
- Alle 27 öffentlichen Funktionen wurden mit bösartigen Eingaben aufgerufen (überlange Texte, unmögliche Daten, fremde Kennungen): keine teure Antwort, kein Datenabfluss gefunden.

## Stand 469 – Große Datenmengen
- **Gefunden:** Supabase liefert je Abfrage höchstens 1000 Zeilen und meldet das nicht. Ab 1000 Fahrzeugen hätte der Check-in manche Autos nicht gefunden, ab 1000 Artikeln wären Inventur und Preisliste, ab 1000 Rechnungen im Zeitraum der DATEV-Export unvollständig gewesen.
- **`src/lib/seiten.js`** liegt unter allen Abfragen: Abgeschnittene Antworten werden in fester Reihenfolge vollständig nachgelesen, zu lange `.in(…)`-Listen aufgeteilt. Geht das nicht, kommt eine Fehlermeldung statt einer unvollständigen Liste. Neue Tabellen oder Sichten ohne `id` dort eintragen, ein Test erinnert daran.
- **Aufträge, Rechnungen, Wareneingang:** Hinweis und „Ältere laden“, wenn nur die neuesten Einträge gezeigt werden.
- **Inventur:** Der Buchbestand wird beim Zählen frisch gelesen.
- Der Test-Server der Praxistests schneidet jetzt wie Supabase nach 1000 Zeilen ab und lehnt zu lange Adressen ab (Fall E1).

## Stand 468 – Datenschutztexte zum KI-Dienst
- Hinweis für Kunden, Verarbeitungsverzeichnis und Dienstleisterliste nannten nur Lieferscheine. Jetzt stehen dort auch Fahrzeugschein, Kennzeichen, Tacho, HU-Sammelrechnungen, Warenkörbe und Diktate sowie der Browser-Anbieter bei Spracheingabe. Quelle ist `KI_DATEN` in `src/lib/datenschutz.js`; ein Test vergleicht sie mit der Function `lieferschein-lesen`.

## Stand 467 – Halterwechsel
- **Check-in:** Kommt ein bekanntes Auto mit neuem Halter, scheiterte das Speichern bisher nach der Unterschrift an der doppelten FIN. Jetzt zeigt Schritt 1, bei wem das Auto steht; „Neuer Halter“ legt den alten Eintrag still. Der neue Halter bekommt einen eigenen Eintrag, Historie und Fotos bleiben beim Vorbesitzer. Weicht der Halter im Fahrzeugschein ab, kommt ein Hinweis.
- **Migration 092:** FIN nur noch unter aktiven Fahrzeugen einmalig, verständliche Meldung; HU-Prüfung, Nachricht und Reifeneinlagerung müssen zu Kunde und Auftrag passen.
- **HU-Sammelrechnung, Kennzeichenfoto, Fahrzeugsuche:** nehmen nicht mehr den ersten Treffer, wenn ein Kennzeichen bei zwei Kunden steht (`src/lib/fahrzeugtreffer.js`).
- **Datenübernahme:** überschreibt kein Fahrzeug mehr, das einem anderen Kunden gehört.

## Stand 466 – Richtig zugeordnet
- **Online-Termine (Migration 091):** `termin_uebernehmen` ordnete allein nach dem Kennzeichen zu. Bei einem verkauften Auto landete der Auftrag beim Vorbesitzer und stand in dessen Kundenportal. Jetzt müssen Name, Telefon oder E-Mail dazu passen; sonst entsteht ein neuer Kunde mit Hinweis in der internen Notiz. Portal-Buchungen gehen direkt an den Portal-Kunden. Telefonnummern werden mit und ohne +49 erkannt.
- **Zuordnung:** Auftrag und Rechnung nehmen kein Fahrzeug eines anderen Kunden mehr an, eine Rechnung muss zu Kunde und Fahrzeug ihres Auftrags passen. Ein späterer Halterwechsel stört offene Aufträge nicht.
- **Festschreiben:** Leistungsdatum, Leistungszeitraum und Zahlungsziel werden auf unsinnige Werte geprüft, bevor nichts mehr zu ändern ist.
- **Grenzen gegen Tippfehler** (`trg_grenzen`) für km-Stand, Preise, Lagermengen, Freigaben, Leihwagen und Datumsfelder. Geprüft wird nur, was sich ändert.

## Stand 465 – Pflichtangaben und deutsche Zeit
- **Migration 090:** `rechnung_festschreiben` lehnt Rechnungen ohne Firmenname, Anschrift und Steuernummer/USt-IdNr. der Werkstatt jetzt auch in der Datenbank ab (Trigger `ac_pflichtangaben` auf den Firmen-Schnappschuss). Stornos bleiben möglich.
- **Zeitzone:** Supabase rechnet in UTC. Kurz nach Mitternacht galt noch der Vortag, in der Neujahrsnacht auch das alte Jahr samt Nummernkreis. Die Datenbank steht jetzt auf `Europe/Berlin` (neue Verbindungen); Festschreiben und `nummer_intern` sind zusätzlich fest darauf eingestellt.
- **Nachtsicherung bleibt in UTC.** Ohne `eTag` leitete `sicherung_belege()` Dateinamen aus einer Uhrzeit als Text ab, je nach Aufrufer in anderer Zeitzone. Neue Funktionen, die Zeiten als Text in Prüfsummen stecken, brauchen `set timezone = 'UTC'`.
- **Testdatenbanken** laufen nach allen Migrationen ebenfalls auf deutscher Zeit (`frischeDatenbank`).
- **Echte App ohne Demo-Datenbank:** `vite.config.js` ersetzt `src/demo/pgrest.js` außerhalb des Demo-Modus. `dist` hat rund 4 statt 21 MB; `scripts-build-praxis.sh` bricht ab, falls die Dateien wieder auftauchen.

## Stand 464 – Praxistests
- **`npm run test:praxis`** baut die echte App und spielt 25 Fälle gegen ein nachgebautes Supabase durch (`tests/praxis/supabase-nachbau.mjs`: PGlite mit allen Migrationen, Rollen aus dem Token, Vorprüfung je Anfrage, Anmeldung samt Zwei-Faktor, Dateiablage mit RLS). Alle Fälle stehen in `TESTFAELLE.md`. Die Demo-Tests prüfen dagegen ohne Rollen und Anmeldung.
- **Gegenprobe:** Ohne Änderungssperre, Freischaltung oder frische Anmeldung schlagen B6, C1 und C4 an.
- **Gefunden:** Ohne eingerichtete Funktion `lieferschein-lesen` kam beim Fotografieren von Tacho, Kennzeichen und Fahrzeugschein eine englische Meldung (jetzt `src/lib/auslesen.js`). Mitarbeiter sahen unter Datenschutz → Fristen einen roten Fehler statt eines Hinweises. Beim Durchgang an der echten App: Eine Rechnung ließ sich ohne Anschrift und Steuernummer der Werkstatt festschreiben (jetzt gesperrt, `rechnungsAngabenFehlen`), und im Entwurf überdeckten sich zwei Texte.
- **`src/demo/postgrest-sql.js`:** Übersetzung der Anfragen in SQL, gemeinsam genutzt von Demo und Nachbau.

## Stand 463 – Server-Zugang
- **Gefunden im echten Supabase:** Die Nachtsicherung scheiterte mit „permission denied“. Die Vorprüfung aus Migration 054 läuft mit der Rolle des Aufrufers, `service_role` durfte sie aber nicht ausführen. Betroffen war jede Edge Function, die den Service-Schlüssel nutzt.
- **Migration 089** vergibt genau dieses eine Recht. `test_089.sql` und `tests/nachtsicherung.test.js` rufen die Vorprüfung jetzt wie PostgREST vor jedem Schritt auf.
- **055 noch einmal ausgeführt** gab Löschrechte zurück, die 070 und 072 entzogen hatten. Die Migration überspringt sich jetzt, sobald 070 eingespielt ist. Reparatur einer betroffenen Datenbank: 070 und 072 erneut ausführen.
- **`npm run sicherung-ueben`** öffnet eine heruntergeladene Nachtsicherung und spielt sie zur Probe in eine PGlite-Datenbank im Arbeitsspeicher ein.

## Stand 462 – In einem Zug
- **Migration 088:** `wareneingang_anlegen` (E-Rechnung samt Lieferant, Artikeln und Posteingang), `bestellung_anlegen` und `sammelrechnung_erstellen` laufen jeweils in einer Transaktion.
- **Versand:** `mitVermerk` in `src/lib/versand.js` trennt Versand und Protokoll. Ist die Mail raus und nur der Vermerk scheitert, meldet die App keinen Fehler mehr, der zum zweiten Senden verleitet.
- **Datenübernahme:** `blockweise` in `src/lib/bloecke.js` macht nach einem Abbruch dort weiter, wo es aufgehört hat. Der Anfangsbestand richtet sich nach dem Bestand zum Zeitpunkt der Buchung.

## Stand 461 – Ganz oder gar nicht
- **Migration 087:** `hu_abrechnen` übernimmt die HU-Sammelrechnung in einer Transaktion. `menge_plus` zählt beim Scannen in der Datenbank hoch, `auftrag_notiz` hängt Notizen an, `pos_tauschen` tauscht Positionen in einem Schritt, `aa_pos_frei` vergibt bei Gleichstand die nächste freie Positionsnummer. Vorher las die App den alten Wert, rechnete und schrieb zurück.
- **Vergessene Positionen:** Der Plausi-Wächter vergleicht vor dem Festschreiben den Rechnungsentwurf mit dem Auftrag und nennt, was erst danach dazukam oder mehr wurde.
- **Bestellung per E-Mail:** Die Bestellung wird vor dem Senden als „bestellt“ belegt. Ein zweites Gerät kann sie nicht noch einmal schicken. Scheitert der Versand, ist sie wieder Entwurf.
- **Belege:** Ausgelesene Positionen werden gemeinsam gespeichert. Ein Wareneingang aus dem Posteingang trägt die Kennung der Mail und entsteht nur einmal.
- **Auftragsfelder** (Wunsch, Notiz, km, Termin) fragen nach, wenn jemand anderes sie inzwischen geändert hat.

## Stand 460 – Formulare überschreiben sich nicht mehr gegenseitig
- **`useAendern(alt)`** (`src/useAendern.js`, Logik in `src/lib/aendern.js`): Kunde, Fahrzeug, Artikel, Lieferant, Leihwagen, Reifen, Unfall, Ticket und Einstellungen speichern nur geänderte Felder. Hat jemand anderes dasselbe Feld inzwischen anders geändert, zeigt die App beide Werte und fragt nach. Neue Formulare für bestehende Datensätze sollen denselben Weg gehen.
- **Pakete:** Neue Positionen werden angelegt, bevor die alten gelöscht werden. Vorher konnte ein Netzabbruch ein leeres Paket hinterlassen.
- **Grenze:** Zwischen Nachsehen und Speichern liegen Sekundenbruchteile, in denen eine Änderung am selben Feld noch durchrutschen kann.

## Stand 459 – Nichts doppelt buchen
- **Migration 086:** Zwei Geräte konnten denselben Auftrag gleichzeitig abrechnen; jetzt sperrt die Datenbank je Auftrag und lehnt die zweite Rechnung ab, auch beim Festschreiben alter Doppelentwürfe. Nach einem Storno geht es wieder.
- **Gleiche Zahlung, Lagerbewegung oder Bonusbuchung** innerhalb von zwei Minuten wird abgelehnt, außer die Bemerkung ist anders. Jede Mahnstufe je Rechnung nur einmal in 24 Stunden.
- **Grenze der Tests:** PGlite hat nur eine Verbindung. Das Warten zweier echter Verbindungen aufeinander ist nicht getestet, nur die Prüfung danach.

## Stand 458 – Kundendaten vollständig löschen
- **Migration 085:** Nach dem Löschen eines Kunden blieben Name und E-Mail in Widerrufen (der Auslöser aus 068 ruht beim Löschen), der E-Mail-Verlauf, Teamnachrichten zum Auftrag, Kennzeichen und Fahrgestellnummer in der HU-Liste und mehrere Notizen. Alles wird jetzt mit geleert, auch im Protokoll; schon gelöschte Kunden werden nachgeholt.
- **Neue Löschfrist** „E-Mail-Verlauf, Leihverträge, Widerrufe“: Vorgabe 8 Jahre, mindestens 6. Kundenwunsch und Name an Freigaben verfallen auch ohne Foto und Unterschrift.
- **Neue Tabellen mit Kundenbezug** müssen in `kunde_rest_leeren` und, falls sie Schutzauslöser haben, in `trigger_schalten` aufgenommen werden.
- **Bewusst offen:** Festgeschriebene Rechnungen behalten Name und Anschrift; eine Löschung nach Ablauf der Aufbewahrung gibt es noch nicht. Teamnachrichten ohne Auftrag werden nicht durchsucht.

## Stand 457 – Steuereinstellungen und Beträge
- **Migration 084:** Steuersätze und DATEV-Einstellungen ändert nur ein Chef-Konto. Grenzen: Mahngebühr bis 100 €, Basiszins −5 bis 20 %, Steuersatz 0 bis 30 %, Zahlungsziel bis 365 Tage, Position bis 1.000.000 €. Geprüft wird nur, was sich ändert; Altbestand bleibt bearbeitbar.
- **Bewusst offen:** Stundensatz, Aufschläge, Mahngebühren und Paketpreise darf weiterhin jedes Mitarbeiterkonto ändern (innerhalb der Grenzen, mit Eintrag im Änderungsprotokoll).

## Stand 456 – Offline-Warteschlange löst sich, gemerkte Daten laufen ab
- **Warteschlange:** Lehnt die Datenbank einen Vorgang fünfmal ab (z. B. Auftrag inzwischen abgerechnet), zeigt die Leiste Vorgang und Grund; „Verwerfen“ entfernt genau diesen nach Rückfrage, danach laufen die übrigen weiter. Vorher blieb alles Folgende dauerhaft hängen.
- **Gemerkte Kundendaten** im Browser gelten höchstens 7 Tage und werden beim Start der App gelöscht, auch ohne Anmeldung. Nicht gesendete Änderungen bleiben erhalten.

## Stand 455 – Erreichbar bleiben, zweite Ebene im Browser
- **Postfach:** Mails über 40 MB werden nicht mehr geladen; unlesbare, übergroße oder von der Datenbank abgelehnte Mails bekommen einen Stern (`\\Flagged`), bleiben ungelesen und werden beim nächsten Abruf übersprungen. Vorher konnten 50 solche Mails den Abruf dauerhaft blockieren. Höchstens 20 Anhänge je Mail; Absender, Betreff, Dateiname und Datum werden bereinigt. Vorübergehende Störungen führen weiter zu einem neuen Versuch.
- **Mailversand:** Der Inhalt eines Anhangs muss zur Endung passen.
- **Browser:** Die Content-Security-Policy steht zusätzlich als `<meta>` in der gebauten Seite (`mitCsp`). Schutz vor Einbetten (`frame-ancestors`) geht nur über den Header.
- **Migration 083:** Index für jede Verknüpfung (vorher fehlten 42). Neue Fremdschlüssel ohne Index meldet `pruefen.sql` Zeile 32.

## Stand 454 – Echte Zeiten und Namen in Nachweisen
- **Migration 082:** `trg_nachweis` auf 14 Tabellen. „Gebucht“ (Wareneingang, Inventur) nur, wenn die Lagerbewegungen dazu passen; Zeit und Name setzt die Datenbank. Bankumsatz „zugeordnet“ nur mit passender Zahlung oder Lieferantenbeleg. Zeiten in der Zukunft werden auf jetzt gesetzt. Kundennummer, Anonymisierungsvermerk und Kundenangaben einer Terminanfrage sind fest.
- **Grenze:** Ob eine E-Mail wirklich hinausging, meldet die App; das Versandprotokoll belegt nur, wer es wann eingetragen hat.

## Stand 453 – Abrechnung und Zahlungen
- **Migration 081:** Den Status „abgerechnet“ setzt nur noch das Festschreiben der Rechnung, zurück geht es nur über das Storno (Altfälle ohne Rechnung lassen sich öffnen). Positionen abgerechneter Aufträge sind fest, Lieferschein-Zuordnung und Einkaufspreis bleiben änderbar. Auftragsnummer fest, Kunde und Fahrzeug fest nach Unterschrift oder Abrechnung.
- **Zahlungen:** nicht in der Zukunft, höchstens ein Jahr vor der Rechnung, zusammen höchstens doppelter Rechnungsbetrag + 100 €, nie mehr zurück als bezahlt. Überzahlungen bleiben also möglich.
- **Grenze:** Ein Check-in ohne Netz trägt die Uhrzeit des Geräts; eine rückdatierte Unterschrift wird nicht abgewiesen, der wirkliche Speicherzeitpunkt steht im Änderungsprotokoll.

## Stand 452 – Echtheit von Freigaben und Kundennachrichten
- **Migration 080:** `trg_echtheit` auf `freigabe` und `nachricht`. Direkt über die Schnittstelle darf ein Konto nur anfragen, zurückziehen und als Werkstatt schreiben. Zusagen, Ablehnungen und Kundennachrichten entstehen nur in den Funktionen hinter dem Kundenlink. Grenze: Wer den Link kennt, kann ihn auch öffnen, also auch Mitarbeiter.
- **Online-Termine:** Öffnungszeiten, Vorlauf und Zeitraum werden beim Ändern geprüft; unsinnige Werte legten die Terminseite lahm.
- Geprüft und in Ordnung: alle 27 öffentlichen Funktionen mit leeren, riesigen und unendlichen Werten; Bankverbindung, Kundenlink-Adresse, Löschungen und Push-Ziele aus Sicht eines Mitarbeiterkontos.

## Stand 451 – Eingaben begrenzt
- **Migration 079:** Regel `eingaben_gueltig` je Tabelle. Fotos und Unterschriften nur als eingebettetes JPEG, PNG oder WebP (vorher auch fremde Adressen und SVG), Texte bis 100.000 Zeichen, Belege bis 40 Millionen, E-Mail und Betreff ohne Steuerzeichen, Datum 1800 bis 2199. Ausgenommen ist nur `audit_log`. Neue Bildspalten `bild` oder `unterschrift` nennen, dann greift die Regel beim erneuten Ausführen.
- **Check-in:** Nach einem Fehler berichtigte Angaben eines neuen Kunden kommen beim zweiten Anlauf an.

## Stand 450 – Gültige Werte, Check-in ohne Verluste
- **Migration 078:** Jede Tabelle hat die Regel `werte_gueltig`: kein `NaN`, kein unendlich, bei Zahlen und Daten. Vorher nahm die Datenbank beides an (`'NaN' > 0` ist in Postgres wahr). Neue Tabellen: Migration erneut ausführen oder Regel mitbringen; `pruefen.sql` und `test_078.sql` finden vergessene Spalten.
- **Durchsicht:** Prüfpunkte werden geprüft und gekürzt gespeichert. Die Werkstatt schickt nur Änderungen (`geaendertePunkte`), zwei Handys überschreiben sich nicht mehr. Doppelte und fremde Angebots-IDs werden abgewiesen.
- **Check-in:** feste IDs je Check-in. Vorher legte „Annehmen“ nach einem Fehler einen zweiten Auftrag an. Der angefangene Check-in liegt bis zu 24 Stunden auf dem Gerät (`src/lib/entwurf.js`), ohne Unterschrift, und wird beim Abmelden gelöscht.
- **Nicht möglich:** Massenhaftes Auslesen je Konto in der Datenbank zu zählen. Lesende Anfragen laufen bei PostgREST schreibgeschützt; das ginge nur über die Protokolle von Supabase.

## Stand 449 – Durchsicht mit Piktogrammen und Zusatzangeboten
- **Check-in in fünf Schritten:** neu ist „Prüfen“. `src/lib/durchsicht.js` hält Prüfpunkte, Arbeiten und Begründungen, `src/Piktogramm.jsx` die Bilder, `src/Durchsicht.jsx` die Oberfläche (Check-in, Auftrag, Halle, Pakete). Nicht Angekreuztes gilt als nicht geprüft und steht so im Protokoll.
- **Migration 077:** `fahrzeugcheck` (je Auftrag einmal Annahme, einmal Werkstatt) und `zusatzangebot` (Standardpreise). Geschrieben wird nur über `check_speichern`: Ja wird eine Position, „überlegt noch“ mit Preis eine Freigabe-Anfrage, beides mit der ID des Angebots und damit wiederholbar (offline). Eine Zusage lässt sich dort nicht zurücknehmen; nach der Unterschrift steht die Annahme fest.
- **Bewusst so:** Kein Angebot ist vorausgewählt, Ja geht nur mit Preis, Gründe kommen nur aus den eigenen Daten.
- **Fehler behoben:** Beim Anonymisieren eines Kunden blieben Titel und Beschreibung seiner Tickets stehen (seit 071). Bei bekannten Autos fehlten Kennzeichen und Fahrzeug im Annahmeprotokoll nach dem Check-in.
- Der alte „Zustandscheck“ (speicherte nichts) ist entfallen. Tests: `test_077.sql`, `tests/durchsicht.test.js`, Check-in im Browsertest.

## Stand 448 – Nachtsicherung in Schritten, Kopie außer Haus
- **Migration 076 und `datensicherung/nacht.js`:** Jeder Aufruf sichert ein Stück und merkt sich den Stand in der Datenbank (Grenze bei Supabase: 2 Sekunden Rechenzeit). Bricht ein Aufruf ab, macht der nächste mit kleineren Stücken weiter. Der Zeitplan ruft nachts alle zwei Minuten auf.
- **Außer Haus:** beliebiger S3-Speicher (`_shared/s3.js`, ohne Fremdpaket), nur verschlüsselt. Fotos und Belege liegen einmal unter ihrer Prüfsumme und werden nach 90 Tagen erneuert. Anderes Passwort oder anderer Bucket: alles geht noch einmal hinaus.
- **Fehler behoben:** Die Sicherung las Beträge als JavaScript-Zahlen, aus `165.40` wurde `165.4`. Nach dem Zurückspielen meldete `pruefe_hashkette()` deshalb alle Rechnungen als verändert. Daten bleiben jetzt Text (Format 2 und 3); Sicherungen davor behalten den Fehler.
- **Protokoll:** Unveränderte Texte über 4000 Zeichen (Fotos, Unterschriften) stehen als `sha256:…` im Änderungsprotokoll, voll nur beim Ändern oder Löschen.
- **Wiederherstellen:** auch direkt aus dem Speicher (`--speicher`) oder aus einem Ordner. Überschriebene Dateien holt das Skript aus älteren Fassungen.
- Tests: `test_076.sql`, `tests/nachtsicherung.test.js`, `tests/sicherung.test.js`. Grenze: nicht gegen echtes Supabase oder einen echten Speicheranbieter getestet.

## Stand 447 – Kundenlinks laufen ab
- **Migration 075:** `kunde.portal_bis`. Neuer Link: 12 Monate. Neuer Auftrag: wieder 12 Monate. Abgelaufene Links leben nicht auf, sondern werden beim nächsten Auftrag entfernt. Bestand: 12 Monate ab letztem Auftrag, mindestens 30 Tage.
- Die Ablaufprüfung wird in alle 13 Portal-Funktionen eingesetzt; die Migration bricht ab, wenn eine fehlt. Neue Portal-Funktionen brauchen `portal_token = p_token and portal_bis > now()`.
- Erinnerungen lassen den Link weg, wenn er in weniger als 30 Tagen abläuft (`portalAktiv` in `src/lib/kundenlink.js`).

## Stand 446 – Wiederherstellung, vollständige Sicherung, Überschreibschutz
- **Wiederherstellen:** `scripts/wiederherstellen.mjs` macht aus einer Sicherung ein SQL-Skript für ein leeres Projekt (alles oder nichts, Auslöser ruhen, Zähler werden nachgestellt, fehlende Verweise gemeldet). `mitarbeiter_zugang` und `sicherheit` bleiben wie im Ziel.
- **Fehler behoben:** Die Sicherung las Tabellen seitenweise ohne feste Reihenfolge und hörte bei der ersten kürzeren Seite auf. Bei großen Tabellen oder kleinerem „Max rows“ konnten Datensätze fehlen. Jetzt in Schlüsselreihenfolge bis zur leeren Seite. Neue Tabellen mit anderem Schlüssel als `id` in `SCHLUESSEL` (kern.js) eintragen, der Test meldet sie.
- Manuelle Sicherung enthält auf Wunsch den Speicherbereich `belege`; Format WBAK2 (PBKDF2 mit 600.000 Runden), WBAK1 bleibt lesbar; Passwort ab 12 Zeichen.
- **Migration 074:** höchstens 500 Änderungen je Befehl in allen Tabellen (bisher fünf); vier weitere Tabellen im Änderungsprotokoll.
- Grenze: Zurückspielen in ein echtes Supabase-Projekt ist nicht getestet, nur in PGlite.

## Stand 445 – Notsperre, Zugangszeiten, Trusted Types
- **Notsperre (Migration 073):** Ein Chef sperrt unter Einstellungen → Zugänge alle Mitarbeiterkonten, Kundenlinks und die Terminbuchung und beendet alle anderen Anmeldungen. Impressum, Datenschutzhinweis und Widerruf bleiben offen. Kundenlinks sperrt die Vorprüfung (`zugang_pruefen`), Konten zusätzlich jede Zeilenregel.
- **Zugangszeiten:** Mitarbeiter nur an gewählten Tagen und Uhrzeiten (deutsche Zeit), Chefs immer. Ohne Chef-Konto gilt beides nicht. Notausgang im SQL-Editor: `update sicherheit set notsperre = false, zeit_von = null, zeit_bis = null;`
- **Trusted Types:** Der Browser nimmt HTML und Skriptadressen aus Text nicht mehr an (`src/lib/fremdcode.js`, Header in `scripts/sicherheitsheader.mjs`). Neue Bibliotheken, die `innerHTML` benutzen, scheitern dadurch im Browsertest.

## Stand 444 – Löschrechte und Kontoalarm
- **Löschrechte (Migration 072):** Angemeldete Konten dürfen nur noch in 13 statt 38 Tabellen löschen, nämlich dort, wo die App einen Löschknopf hat. `test_072.sql` vergleicht die Liste genau: Wer eine neue Löschfunktion baut, muss sie dort und in der Migration eintragen.
- **Kontoalarm:** Geändertes Passwort, geänderte E-Mail und ein eingerichteter oder entfernter zweiter Faktor stehen im Sicherheitsprotokoll und lösen eine Meldung aus. Fehler im Alarm verhindern nie eine Anmeldung.
- **Abmelden** (`src/lib/aufraeumen.js`) entfernt auch Notizzettel der Übersicht aus dem Browser, ebenso wenn ein anderer Tab oder der Chef das Gerät abmeldet.
- Tickets zu einem Auftrag gehören immer zum Kunden des Auftrags.

## Stand 443 – Neuigkeiten, Tickets, Übersicht zum Selbstbauen
- **Zähler im Menü (Migration 071):** Posteingang, Chat, Terminanfragen, Tickets und Datenschutz zeigen, wie viel offen ist (`neues_zaehler()`), dazu Browser-Tab und App-Symbol. `#/neues` listet alles Geschehene, gelesen/ungelesen je Konto (`meldung_stand`).
- **Tickets** (`#/tickets`): Tafel mit Drag & Drop, am Handy eine Spalte je Status. Verlauf und Meldungen schreibt die Datenbank, Kommentare sind unveränderbar, Löschen gibt es nicht. Tickets stehen in der DSGVO-Auskunft und werden beim Löschen des Kunden geleert.
- **Übersicht** (`src/DashboardUmbau.jsx`, `src/lib/dashboardLayout.js`): Bausteine ziehen, Größe wählen, mehrere Ansichten, Vorlagen, Rückgängig. Gespeichert im Konto (`uebersicht`, nur über Funktionen lesbar), die alte Einstellung vom Gerät wird übernommen. Neuer Baustein: Eintrag in `MODULES` und in `inhalte` (`Dashboard.jsx`).
- `src/lib/ziehen.js`: Ziehen mit Maus, Finger und Stift ohne Zusatzpaket.

## Stand 442 – Zweite Reihe
- **Lücke geschlossen (Migration 070):** 13 Funktionen mit erhöhten Rechten (z. B. Rechnung festschreiben, Bonus buchen) prüften das Konto nicht selbst, sondern verließen sich auf die Vorprüfung der API. War die nicht aktiv, konnte sie ein nicht freigeschaltetes Konto aufrufen. `test_070.sql` verlangt die Prüfung jetzt für alle solchen Funktionen, auch für künftige.
- **Urheber:** Wer etwas erfasst hat, setzt die Datenbank (`aa_urheber`), bei unveränderbaren Aufzeichnungen auch den Zeitpunkt.
- **Meldungen und Sicherungsprotokoll** kann kein Konto mehr löschen, verändern oder erfinden. Freigabe-Links zeigen 180 Tage nach Fristende nichts mehr.
- **Alarm** bei der ersten neuen Anmeldung nach 90 Tagen Pause, Hinweis auf lange ungenutzte Konten.
- **Functions:** `mail-senden` verschickt nur PDF, XML, CSV, ICS und Bilder. Push-Nachrichten führen nur auf Seiten der App. Obergrenzen auch für Push (20/Stunde) und Postfach (30/Stunde).
- **Header:** HSTS (ein Jahr nur noch https), Cross-Origin-Resource-Policy.

## Stand 441 – Alarm, Geräte, Bestätigung, Obergrenzen
- **Fehler behoben:** „Sicherung jetzt erstellen“ hätte auf Supabase vier für die App gesperrte Tabellen ohne Hinweis weggelassen (`kundenbonus`, `kundenbonus_buchung`, `mitarbeiter_zugang`, `sicherheit`). Chefs lesen sie jetzt über `sicherung_geschuetzt`. Die automatische Sicherung war nicht betroffen.
- **Migration 069:** Heikle Chef-Aktionen verlangen eine Anmeldung, die höchstens 30 Minuten alt ist. Die App fragt nach Code oder Passwort und wiederholt die Aktion (`src/lib/anmeldung.js`). Dazu Geräteliste mit Einzelabmeldung, Alarm bei neuem Gerät, Sicherheitsprotokoll für Chefs (12 Monate) und Obergrenzen je Konto (E-Mail 150/Stunde und 400/Tag, KI 80/Stunde und 400/Tag). Telefon, Links und Rechtsangaben der Firma ändern nur Chefs.
- **Lieferkette:** GitHub Actions sind auf feste Prüfsummen gesetzt, KoSIT-Downloads werden geprüft, npm führt keine Installationsskripte aus, Updates warten 7 Tage. CodeQL prüft den Code, `tests/geheimnisse.test.js` sucht nach versehentlich gespeicherten Schlüsseln.
- **Nicht geprüft:** Verhalten auf echtem Supabase, vor allem Trigger auf `auth.sessions` und die Zeitangabe der letzten Anmeldung im Token.

## Stand 440 – Impressum, Widerruf, Werbung nur mit Einwilligung
- **Impressum** (`#/impressum`) aus den Firmendaten, auf allen Kundenseiten verlinkt. „Datenschutz → Impressum und Hinweise“ zeigt fehlende Pflichtangaben. Die Steuernummer wird nie veröffentlicht.
- **Migration 068, Online-Widerruf** (§ 356a BGB): Belehrung bei der Freigabe, `#/widerruf` ohne Anmeldung, Liste und Aufgabe in der Werkstatt. **Ausgeschaltet**, bis `firma.widerruf_online` gesetzt wird. In der Demo eingeschaltet.
- **Edge Function `kunden-bestaetigung`** (ohne JWT-Prüfung): schickt Auftrags- und Eingangsbestätigung. Der Aufrufer nennt nur eine Kennung, Text und Empfänger kommen aus der Datenbank, jede Mail geht einmal raus. Fehlt sie, bestätigt die Werkstatt per Knopf.
- **Werbung:** Bewertungsanfragen gehen nur an Kunden mit Einwilligung. Erinnerungen, Aktionen und Einladungen zu Aktionstagen gehen ohne Einwilligung nur nach ausdrücklicher Bestätigung (§ 7 Abs. 3 UWG) raus.
- **Offen:** Die Rechtstexte sind Vorlagen (amtliche Muster) und nicht anwaltlich geprüft. Ob eine Erweiterung eines Werkstattauftrags ein Fernabsatzvertrag ist, muss ein Anwalt beurteilen.

## Stand 439 – Datenschutz (DSGVO) und weitere Schutzebenen
- **Migration 067, Datenschutz:** Seite „Datenschutz“ mit Anfragen (1 Monat) und Datenpannen (72 Stunden), Löschfristen, Verarbeitungsverzeichnis als PDF und Datenschutzhinweis für Kunden (`#/datenschutz-hinweis`, verlinkt bei Termin, Portal und Freigabe).
- **Am Kunden:** Auskunft als PDF/JSON, Einwilligungen in Werbung, Anonymisieren. Gelöschte Angaben verschwinden auch aus `audit_log`. Festgeschriebene Rechnungen und die Hash-Kette bleiben unverändert. Die Schutztrigger sind dafür nur innerhalb der einen Transaktion aus (`werkstatt_intern.trigger_schalten`, nicht über die API aufrufbar).
- **Sitzungen:** `ist_mitarbeiter()` prüft, ob die Anmeldung noch besteht (`auth.sessions`). Abmelden wirkt sofort, Chefs können Konten auf allen Geräten abmelden. Kann die Datenbank `auth.sessions` nicht lesen, entfällt diese Prüfung.
- **Nur Chefs:** Änderungsprotokoll, Datensicherung, Auskunft, Löschen.
- **Grenzen:** Alte Datensicherungen enthalten gelöschte Kunden, bis sie ablaufen. Nach einer Wiederherstellung die Löschungen aus der Vorgangsliste wiederholen. Nach erneutem Ausführen von 054 oder 065 auch 067 wiederholen (`pruefen.sql` meldet es).

## Stand 438 – Kalender mit fünf Ansichten
- Terminplan: Liste, Tag, Woche, Monat, Agenda (14 Tage). Die letzte Ansicht merkt sich das Gerät. In Woche und Monat Termine auf einen anderen Tag ziehen, Uhrzeit und Platz bleiben.
- Leihwagen (Ausgabe, Rückgabe) und Abholzeiten stehen mit im Kalender, Platzfilter für alle Ansichten.
- Rechenteil in `src/lib/kalender.js` (Zeiträume, Kalenderwoche, bewegliche Feiertage in Bayern), Oberfläche in `src/KalenderAnsichten.jsx`.

## Stand 437 – Altteile automatisch, Teile einzeln zuordnen
- Migration 066: Austauschteil im Wareneingang (auch Entwurf) legt einen offenen Fall unter „Rückgabe & Altteile“ an und hält ihn aktuell. Erkennung über den Haken im Artikel oder den Namen (`ist_austauschteil`). Pfand je Stück merkt sich `artikel.pfand_netto`.
- Teile zuordnen: ein Stück je Ziehen, −/+/Alle, Meldung mit Rückgängig, zugeordnete Teile stehen am Auftrag. Mehrfaches Ziehen zählt dieselbe Zeile hoch.
- Breite Schriften: Knöpfe in Halle und Check-in brechen am Handy um.

## Stand 436 – Übersicht und Demo aufgeräumt
- Übersicht: „Heute zu tun“ (`src/lib/heuteZuTun.js`) sammelt anstehende Aufgaben, Dringendes zuerst. Die doppelten Schnellzugriffe sind weg. Standardansicht ist kürzer; Skonto, Reifenangebote und Qualitätsziele lassen sich über „Anpassen“ einblenden. Gespeicherte Ansichten bleiben unverändert.
- Demo: Rundgang in 6 Schritten (`src/lib/rundgang.js`, `src/DemoLeiste.jsx`), schmale Demo-Leiste, neues Startbild.
- `Table`: `handy: 'l1'…'l4' | 'r1'…'r4' | 'weg'` an den Spalten zeigt die Liste am Handy als Karten (Aufträge, Rechnungen, Kunden, Übersicht). Andere Tabellen sind unverändert.
- Halle: große Knöpfe vor den Meldungen. Terminplan: „Freie Termine finden“ ist zugeklappt.

## Stand 435 – Weitere Schutzebenen
- **Migration 065, Zwei-Faktor:** Hat ein Konto einen bestätigten Faktor, verlangt `ist_mitarbeiter()` eine Anmeldung mit Code (`aal2`). Das wirkt in Vorprüfung, Zeilenregeln, Dateispeicher und Edge Functions. Als Pflicht für alle schaltbar, nur wenn der Chef selbst mit Code angemeldet ist.
- **Rolle Chef:** Zugänge, Bankverbindung, Steuer- und Firmenangaben nur für Chefs (Trigger auf `firma`). Ohne eingetragenen Chef gelten alle Freigeschalteten als Chef (Notfall), wer dann verwaltet, wird es.
- **Massenschutz:** Löschen höchstens 100, Ändern von Kunden, Fahrzeugen, Artikeln, Lieferanten und Aufträgen höchstens 500 Zeilen je Befehl. Grenze: Viele einzelne Befehle hält das nicht auf; dafür gibt es Protokoll und Sicherung.
- **Automatisches Abmelden** je Gerät (Standard 12 Stunden), nur dieses Gerät, nicht ohne Netz.
- **Behoben:** Erneutes Ausführen von 054, wozu die App selbst riet, schaltete gesperrte und wartende Konten wieder frei.

## Stand 434 – Teilebestellung gehärtet
- **Migration 064, behoben:** Gleiche Bestellnummer bei zwei Händlern übernahm das falsche Teil. Entfernen einer Lieferschein-Zuordnung löschte das bestellte Teil aus dem Auftrag (`zuordnung_loesen()`). Eine belegte Artikelnummer brach das Einlesen ab.
- **Warenkorb lesen, behoben:** Ausgelesene Preise mit mehr als vier Nachkommastellen wurden millionenfach zu hoch. Teile wie „Summenrad“ fielen als Summenzeile weg. Versandkosten und mehrdeutige Zahlen („1.000“) werden jetzt angezeigt.
- **Behoben (ganze App):** Eine abgebrochene Rückfrage zeigte trotzdem die Erfolgsmeldung, z. B. „Bestellung verschickt“. Regel: in `run(...)` bei Abbruch `return false`; `tests/abbruch.test.js` prüft das.
- Vor dem Übernehmen steht bei jeder Zeile, welcher Artikel erkannt wurde. Warnung beim Abrechnen oder Stornieren, wenn bestellte Teile noch fehlen.

## Stand 433 – Teile beim Großhändler bestellen
- **Karte „Teile bestellen“ am Auftrag:** Shop des Lieferanten öffnen (`lieferant.shop_url`), Fahrgestellnummer kopieren, **Warenkorb übernehmen** (kopierte Tabelle oder CSV, `src/lib/warenkorb.js`), vorhandene Positionen bestellen, Stand je Bestellung.
- **Migration 063:** `warenkorb_uebernehmen()` legt Artikel, Auftragspositionen und Bestellung in einem Schritt an; `import_ref` verhindert doppeltes Übernehmen. `lieferant_artikel` merkt sich die Bestellnummern der Händler, damit Lieferscheine denselben Artikel finden.
- **Behoben:** Ein schon eingetragenes Teil wurde beim Zuordnen des Lieferscheins ein zweites Mal auf den Auftrag gesetzt. Bestellte Positionen werden jetzt verbunden, Teillieferungen geteilt. Gilt nur für Positionen mit Bestellung; frei eingetragene Teile ohne Bestellung werden weiterhin zusätzlich angelegt.
- Lieferscheine ohne Fahrgestellnummer werden über die Bestellung zugeordnet, wenn genau ein offener Auftrag auf das Teil wartet.
- **WM / Stahlgruber:** Beide bieten Schnittstellen (WMKAT+, STAkis), veröffentlichen aber kein Format; nichts davon ist nachgebaut. Erkannt wird „WM-Nr.“ neben „Art-Nr.“ wie im WM-Shop. Ein Warenkorb geht auch als PDF oder Bildschirmfoto (braucht die Funktion `lieferschein-lesen`).
- **Nicht enthalten:** Live-Preise, Verfügbarkeit und Bestellung direkt beim Händler. Dafür braucht es Zugang und Schnittstellenbeschreibung vom Händler (z. B. TecCom, TOPMOTIVE).

## Stand 432 – Leihwagen, Versicherungsdokumente, Altteilsteuer
- **Migration 060 – Leihwagen** (`/leihwagen`): Wagen, Reservierung, Ausgabe und Rücknahme mit Führerscheinprüfung, km, Tank, Schäden, Fotos, Unterschrift; Vertrag als PDF, 14-Tage-Kalender, „Wer ist gefahren?“ für Bußgelder. Datenbank verhindert Doppelbelegung, Ausgabe ohne Unterschrift/Führerschein und Änderungen am unterschriebenen Vertrag. Miete (angefangene 24 h, 1 h Kulanz, Mehrkilometer) geht genau einmal als Position auf den Auftrag. Es werden keine Führerscheinkopien gespeichert.
- **Unfall & Versicherung am Auftrag:** Schadendaten, daraus gefüllt: Abtretung (nur Haftpflicht, nur Reparaturkosten, erfüllungshalber), Kasko-Zahlungsanweisung, Kostenübernahme, Datenweitergabe, Reparaturbestätigung. Unterschriebene Dokumente sind fest und speichern ihren Wortlaut. **Alle Texte sind ungeprüfte Entwürfe** und so gekennzeichnet, bis sie unter Dokumente → Vorlagen freigegeben sind.
- **Migration 061 – Altteilsteuer:** `altteil_netto` je Position erhöht nur die Bemessungsgrundlage (Abschn. 10.5 Abs. 3 UStAE, Beispiel 1.000 € → 1.209 €). Artikel als „Austauschteil“ setzen 10 % automatisch. E-Rechnung nach KoSIT-Testfall 03.06a. DATEV: braucht das Konto „Verrechnung Altteilwert“ vom Steuerberater, sonst Warnung statt falscher Buchung.
- **Steuerfälle ohne USt** mit Pflichthinweis und E-Rechnungs-Kennzeichen: EU-Lieferung, Reverse Charge (beide nur mit USt-IdNr.), Ausfuhr, Differenzbesteuerung, durchlaufender Posten. Auswählbare Steuersätze in den Einstellungen. Prüfsummen alter Rechnungen bleiben gültig (Test).
- **Migration 062:** 17 Views liefen mit Eigentümerrechten und umgingen `nur_mitarbeiter` (nur die API-Vorprüfung schützte). Jetzt `security_invoker`; `test_062.sql` prüft auch künftige Views. Gegenprobe ohne 062 rot.
