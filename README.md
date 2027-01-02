# Werkstatt-App

Rechnung, Warenwirtschaft, Aufträge, Reifenhotel und Kooperationsabrechnung für die Kfz-Werkstatt.
React-Oberfläche plus Supabase (PostgreSQL). Die GoBD-Sicherungen sitzen direkt in der Datenbank.

**Eine Installation = eine Firma.** Der Partnerbetrieb bekommt ein eigenes Supabase-Projekt mit demselben Code.
Daten können so nie vermischt werden.

## Demo mit Musterbetrieb

`npm run build:demo` baut eine Demo, die komplett im Browser läuft (PGlite). Beim ersten Start spielt sie
**das letzte Jahr Werkstattbetrieb** durch. Grundlage ist ein fiktiver Ein-Mann-Betrieb, die *Kfz-Service Muster* in Prien am Chiemsee:

- ~255 Kunden aus dem Chiemgau und ~300 Fahrzeuge, ~840 Aufträge und Rechnungen, alle festgeschrieben (Hashkette lückenlos)
- Umsatz ca. 230–240 T€ netto mit Saisonspitzen im April und Oktober/November (Reifenwechsel)
- Einkauf über 4 Lieferanten mit Skonto, DEKRA-HU als Sammelrechnung, Reifenhotel mit ~120 eingelagerten Sätzen
- Zahlungseingänge (Karte/bar/Überweisung), säumige Kunden mit Mahnstufen, Inventur zum Jahresende
- Feiertage Bayern plus Betriebsurlaub

Der Generator liegt in `src/demo/historie.js`. Er ist deterministisch (fester Zufalls-Seed) und erzeugt die Daten bis
zum aktuellen Tag. Alle Buchungen laufen über dieselben Datenbank-Funktionen wie im Echtbetrieb. Dafür wird während der
Erzeugung nur die Uhr der Datenbank zurückgedreht.
Die Daten werden im Arbeitsspeicher gebaut und dann einmal in den Browser-Speicher übernommen.
Bankumsätze (CSV/CAMT) sind nicht dabei, die importierst du zum Testen selbst.

---

## Was drin ist

| Bereich | Funktionen |
|---|---|
| **Übersicht** | Umsatz und Rohertrag im Monat, offene Posten, Kooperationsverdienst, Lagerwert, 12-Monats-Diagramm, offene Aufträge, überfällige Rechnungen, Nachbestellliste, HU-Fälligkeiten (Kunden anrufen), GoBD-Prüfstatus |
| **Aufträge** | Annahme mit Fahrzeug und km-Stand, Status (angenommen → in Arbeit → fertig), Teile per Suche mit automatischem Preis, Arbeitszeit mit Stundensatz, freie Positionen, „Rechnung erstellen“ |
| **Rechnungen** | Entwurf → Festschreiben (Nummer, Hash, unveränderbar), PDF nach DIN 5008, **E-Rechnung XRechnung 3.0** (offiziell validiert), Zahlungen und Teilzahlungen, Storno, Filter nach offen/überfällig/bezahlt |
| **Bank** | Kontoauszug importieren (CAMT.053-XML, auch als ZIP, MT940, CSV von Sparkasse, Volksbank, DKB u. a. oder PDF, wenn sich der Kontostand nachrechnen lässt). Zahlungseingänge werden über Rechnungsnummer, Betrag und Name den offenen Rechnungen zugeordnet und als Zahlung gebucht. Ausgänge werden Lieferantenrechnungen zugeordnet. Eindeutige Treffer lassen sich mit einem Klick übernehmen, Doppelimporte werden erkannt. Überzahlung und doppelte Zuordnung blockiert die Datenbank. Bankdaten sind unveränderbar, Zuordnungen werden per Gegenbuchung aufgehoben. |
| **Reifenhotel** | Einlagern mit Lagerplatz, Profiltiefe je Rad, DOT, Felge, RDKS. Warnung bei knappem Profil (Verkaufschance), Auslagern |
| **Kooperation** | Monatlicher Sammelauftrag für den Partnerbetrieb: Öl, Reifen, Teile (automatisch EK + Kooperationsaufschlag), deine Mitarbeitsstunden. „Monat abrechnen“ erstellt die Sammelrechnung. Verdienst je Kategorie und Verlauf |
| **Kunden & Fahrzeuge** | Suche nach Name, Telefon oder Kennzeichen/FIN, Fahrzeughistorie, Aufträge, Rechnungen und Reifen je Kunde |
| **Artikel & Lager** | Bestand live, Lagerwert, Mindestbestand, Inventur, Korrektur, Eigenverbrauch, Bewegungshistorie |
| **Wareneingang** | **E-Rechnungen von Lieferanten importieren** (XRechnung als XML in CII oder UBL, ZUGFeRD/Factur-X als PDF): Lieferant und Artikel werden automatisch zugeordnet, Dubletten blockiert, das Original-XML wird unveränderbar archiviert. Alternativ Lieferschein von Hand erfassen oder **PDF/Foto per Claude auslesen lassen** |
| **Steuerberater (DATEV)** | Export im DATEV-Format (EXTF 700): Buchungsstapel mit den Ausgangsrechnungen, Debitoren-Stammdaten, alle Rechnungs-PDFs und E-Rechnungen als ZIP. Optional mit Zahlungseingängen und Lieferantenrechnungen. SKR 03 oder SKR 04, Konten anpassbar, Kleinunternehmer möglich. Nicht festgeschrieben, Protokoll und Warnung bei Doppelexport. |
| **Datenübernahme** | Kunden (mit Fahrzeugen), Fahrzeuge und Artikel per CSV aus dem alten Programm übernehmen (Centro Faktura, RepDoc, Excel). Spalten werden automatisch erkannt, Namen und Adressen aufgeteilt, Dubletten erkannt, Anfangsbestände als Inventur gebucht. Vorhandene Daten überspringen oder aktualisieren. |
| **Check-in & Halle (Handy)** | Fahrzeugannahme am Handy: Kennzeichen fotografieren (KI liest aus), Fahrzeugschein fotografieren (das Gerät liest selbst, ohne KI-Dienst, auch offline), Hinweise (HU fällig, Reifen eingelagert, offene Rechnung), Tacho-Foto, Tank, Warnleuchten, 4 Rundum-Fotos, Vorschäden auf der Skizze, Schlüsselfach, Kostengrenze, Unterschrift auf dem Display → Annahmeprotokoll als PDF per Mail. Nach der Unterschrift ist das Protokoll gesperrt. In der Halle: Status, Fotos, Notizen per Sprache, Anrufen/WhatsApp, „abholbereit“-Nachricht. |
| **Digitale Freigabe** | Zusatzarbeit mit Foto und Preis → Kunde bekommt einen Link, gibt ohne Anmeldung frei oder lehnt ab. Freigegebene Arbeit landet automatisch als Position im Auftrag, Entscheidung mit Name und Zeit dokumentiert. |
| **Mahnwesen** | Überfällige Rechnungen in 3 Stufen: Zahlungserinnerung (kostenlos) → Mahnung → letzte Mahnung. Gebühren, Verzugszinsen (Basiszinssatz + 5 bzw. + 9 Punkte) und bei Geschäftskunden die 40-€-Pauschale werden ausgerechnet. Schreiben als PDF-Brief, per Mail mit Rechnung im Anhang. Mahnungen sind nicht löschbar (Nachweis). |
| **Skonto-Wächter** | Skonto je Lieferant (z. B. 2 % in 10 Tagen) oder automatisch aus der E-Rechnung. Übersicht, wo du wie viel sparst und bis wann – rot, wenn's knapp wird. Bankabgleich erkennt auch den Betrag mit Skonto. |
| **Durchsicht mit Piktogrammen** | Beim Check-in oder auf der Bühne ankreuzen: in Ordnung, bald, jetzt nötig (31 Punkte, Reifen mit mm). Aus jedem Befund wird ein Angebot; der Kunde sagt Ja, überlegt noch (Link zum Freigeben) oder Nein. Vorschläge aus der Fahrzeughistorie, eigene Standardpreise unter Pakete |
| **Reifen-Zusatzverkauf** | Eingelagerte Reifen mit wenig Profil (< 3 mm Sommer, < 4 mm Winter) oder älter als 6 Jahre (DOT) → Angebot per Mail/WhatsApp mit passenden Reifen aus deinem Sortiment inkl. Montagepreis. Hinweis auch beim Check-in. |
| **Speisekarte & Pakete** | Ölwechsel, Klimaservice, Räderwechsel … einmal anlegen, mit einem Klick in den Auftrag (auch beim Check-in). Mit Festpreis: eine Preiszeile, Teile mit 0 € darunter – Lager und Rohertrag stimmen trotzdem. |
| **Kunden binden** | Erinnerungen an HU (6 Wochen vorher), Reifenwechsel (Winterreifen eingelagert → Okt–Dez, Sommerreifen → März–Mai) und Inspektion (seit 11 Monaten nicht da). Einzeln per WhatsApp/Anruf oder gesammelt per E-Mail mit Vorschau; niemand wird doppelt erinnert. Bewertungsanfrage ein paar Tage nach der Rechnung (Google-Link), Rundmails für Aktionen mit Filter (Marke, Einlagerung, letzter Besuch). Abmelden jederzeit, alles im Verlauf. |
| **Kundenportal** | Persönlicher Link je Kunde, einmal bestätigt mit Name und Anschrift oder Fahrgestellnummer: Auto-Status in der Werkstatt, offene Freigaben, Fahrzeuge mit HU-Termin, eingelagerte Reifen, Rechnungen als PDF, Kontakt & Bewertung, Erinnerungen abbestellen. Link kann jederzeit neu erzeugt werden (alter wird ungültig). |
| **Positionen diktieren** | Im Auftrag (auch am Handy) „🎤 Diktieren“: „Bremsbeläge vorne, 1,5 Stunden, 5 Liter Öl 5W-30“ → die App macht Positionen daraus, sucht passende Lagerartikel und setzt Preise (Arbeit = Stundensatz). Vor dem Übernehmen prüfen/ändern. Mit Supabase versteht Claude auch freie Sätze. |
| **Scanner** | Barcode/QR per Handykamera, Foto oder Hand-Scanner (USB/Bluetooth): Teile in den Auftrag, Wareneingang (gleiche Packung zählt hoch, unbekannte EAN → Artikel anlegen), Inventur, Halle (Bestand & Lagerplatz eines Teils). |
| **Reifenetiketten** | Im Reifenhotel „🏷 Etiketten“: 4 Etiketten (VL/VR/HL/HR, 100 × 60 mm) mit QR-Code, Lagerplatz, Kennzeichen, Kunde. In der Halle QR scannen → sofort Lagerplatz und Daten. |
| **Inventur** | Zählen per Scanner oder Suche, Buchbestand wird beim Zählen festgehalten, Differenzen mit Wert, „Inventur buchen“ korrigiert die Bestände. Gebuchte Inventuren sind unveränderbar. |
| **Posteingang (Rechnungen)** | Lieferanten schicken an eine eigene Adresse (z. B. rechnung@…). „Postfach abrufen“ holt alle PDF/XML-Anhänge; E-Rechnungen werden direkt importiert (inkl. Skonto), normale PDFs per KI ausgelesen. Original-Anhänge bleiben unverändert gespeichert. |
| **Lager-Extras** | Ladenhüter (über 12 Monate nicht verkauft, gebundenes Geld) und Preisliste des Händlers als CSV einlesen → EK (und optional VK) aktualisieren, mit Vorschau und Prozent-Änderung. |
| **Offline in der Halle** | Kein Netz in der Halle? Die Handy-App zeigt den letzten Stand. Fotos, Notizen, Statuswechsel und komplette Check-ins (mit Unterschrift) werden auf dem Handy gespeichert und automatisch übertragen, sobald wieder Netz da ist – oben steht, wie viele Änderungen warten. |
| **Meldungen & Push** | „Kunde hat freigegeben/abgelehnt“ und „neue Rechnung im Posteingang“ erscheinen sofort in der App (oben rechts und in der Halle unter „Neu“) – und als Push-Nachricht aufs Handy, auch wenn die App zu ist. |
| **💬 Chat – KI-Assistent** | „Frag die App“: Claude beantwortet Fragen aus deinen echten Daten („Wer schuldet mir Geld?“, „Welcher Kunde brachte dieses Jahr am meisten Umsatz?“, „Wie viel 5W-30 ist noch da?“) und bietet Knöpfe an (Kunde/Rechnung öffnen, Mail-Entwurf). Nur lesend – die Datenbank lässt Änderungen gar nicht zu; die Abfragen sind unter jeder Antwort einsehbar. |
| **💬 Chat – Kunden** | Kunden schreiben über ihr Portal oder direkt aus dem Freigabe-Link („Muss das sofort sein?“). Du antwortest im Chat, am Kunden oder am Handy – optional mit E-Mail-Hinweis samt Antwort-Link. Gelesen-Haken, Meldung/Push bei neuer Nachricht, Zähler in der Navigation. Nachrichten sind nicht lösch-/änderbar. |
| **💬 Chat – Team** | Kanal „Allgemein“ und je offenem Auftrag ein eigener Kanal (auch im Auftrag und in der Halle). Für alle, die in dieser Firma angemeldet sind. Senden geht auch offline. |
| **⏱ Zeiterfassung je Auftrag** | Start/Stopp am Handy – startet automatisch mit „Arbeit beginnen“ und stoppt bei „Fertig“. Läuft auch offline (Zeitpunkt vom Handy). Im Büro nachtragen oder korrigieren; nach der Abrechnung gesperrt, alle Änderungen im Protokoll. |
| **📊 Nachkalkulation** | Je Rechnung: Erlös − Material − Lohnkosten = Ergebnis, dazu „€ je Stunde“ gegen Stundensatz und eigene Kosten (Ampel). Schlechteste Aufträge zuerst, Kunden mit dem besten/schlechtesten Stundenertrag, Hinweis bei Teilen ohne EK. Kachel auf der Übersicht. |
| **🛡 Plausi-Wächter** | Prüft jeden Rechnungsentwurf: Verkauf unter EK, 0-€-Teile, vergessene Altöl-/Altreifen-Entsorgung, gestoppte Zeit ohne berechnete Arbeit, doppelte Positionen, fehlender km-Stand, unvollständige Adresse über 250 €. Warnungen erscheinen auch im Festschreiben-Dialog. |
| **📱 GiroCode** | QR-Code zum Überweisen auf jeder offenen Rechnung (PDF, Bildschirm, Kundenportal mit „Jetzt bezahlen“ und Kopier-Knöpfen). Kunde scannt mit der Banking-App – Betrag und Rechnungsnummer stimmen immer. |
| **✉ Abholbereit** | Ein Tipp in der Halle: E-Mail, WhatsApp oder SMS mit Öffnungszeiten, genauem Rechnungsbetrag und Link zum Bezahlen im Kundenportal. |
| **💾 Datensicherung** | Alle Tabellen als ZIP (optional AES-256-verschlüsselt) mit Prüfsummen; „Sicherung prüfen“ öffnet eine Datei und vergleicht jede Tabelle. Erinnerung auf der Übersicht, wenn die letzte Sicherung zu alt ist. Jede Nacht automatisch, auf Wunsch mit verschlüsselter Kopie bei einem zweiten Anbieter (siehe Einrichtung, Schritt 9). |
| **🌙 Darstellung** | Hell, Dunkel oder automatisch wie das Gerät (Schalter unten in der Navigation, in der Halle oben und unter Einstellungen). Alle Farben kommen aus Variablen in `src/styles.css`; Knöpfe: genau eine orange Hauptaktion je Bereich, immer rechts. |
| **📅 Terminplan** | Tagesplan mit einer Spalte je Hebebühne/Reifenplatz, Aufträge per Ziehen verschieben (am Handy: antippen → Zeit/Platz wählen), Doppelbelegung wird rot markiert. Wochenansicht mit Auslastung je Tag. „Ohne Platz“-Liste für Aufträge, die noch eingeplant werden müssen. |
| **🌐 Online-Terminbuchung** | Öffentliche Seite `#/termin` (Link + QR-Code unter Terminplan → Buchung einrichten): Kunde wählt Leistung, Tag, Uhrzeit. Nur wirklich freie Zeiten (Öffnungszeiten, Takt, Vorlauf, bayerische Feiertage, Betriebsruhe, freie Plätze). Kommt als Anfrage rein – ein Klick „Übernehmen“ legt Kunde, Fahrzeug und Auftrag an und wählt einen freien Platz; Bestätigung per WhatsApp/SMS/E-Mail vorformuliert. Spam-Schutz und Begrenzung je Telefonnummer. |
| **⭐ Aktionstage** | z. B. „Ölwechsel-Freitag“: Datum, Uhrzeiten, Takt, Autos gleichzeitig, Festpreis. Erscheint oben auf der Buchungsseite, Kunden sichern sich ihre Uhrzeit. Einladung per Rundmail an alle Kunden mit Einwilligung oder per WhatsApp teilen. Belegung live. |
| **🛒 Bestellvorschlag & Bestellungen** | Vorschlag je Lieferant: Mindestbestand + Bedarf der nächsten 4 Wochen (Verbrauch der letzten 3 Monate oder – in der Saison – Vorjahreszeitraum) − Bestand − schon bestellt. Bestellung mit einem Klick, Text an den Lieferanten fertig, per E-Mail oder „telefonisch bestellt“. Nach dem Versand gesperrt; „Ware ist da“ führt zum Wareneingang. |
| **🔍 Globale Suche** | Strg+K (oder /) überall: Kennzeichen (auch ohne Leerzeichen), Kunde, Telefon, E-Mail, FIN, Auftrags- und Rechnungsnummer, Artikel/EAN. Pfeiltasten + Enter. |
| **HU-Abrechnung** | Sammelrechnung von DEKRA/GTÜ/TÜV/KÜS als PDF einlesen (per Claude). Jede Prüfung wird über Kennzeichen/FIN dem Fahrzeug zugeordnet und mit deinem Aufschlag (Standard EK × 1,20) als Position in den offenen Auftrag gehängt – oder ein neuer Auftrag angelegt. HU-Termin am Fahrzeug wird fortgeschrieben, Sammelrechnung als Lieferantenrechnung gebucht, Doppelabrechnung wird erkannt. |
| **Einstellungen** | Firmendaten, Aufschläge, Kleinunternehmer, Integritätsprüfung, CSV-Export für Steuerberater, Änderungsprotokoll |

## Getestet

- Kompletter Ablauf im Browser automatisiert durchgeklickt: Firma → Lieferant → Artikel → Wareneingang → Kunde/Fahrzeug → Auftrag → Rechnung → Zahlung → Storno → Kooperations-Sammelrechnung → Reifenhotel → Dashboard → Export
- Alle Summen von Hand nachgerechnet (Lagerwert, Rohertrag, Kooperationsverdienst, offene Posten)
- XRechnung mit dem **offiziellen KoSIT-Validator** geprüft – automatisch bei jedem Push in GitHub Actions (`scripts/xrechnung-beispiele.mjs`): Privatkunde, Gewerbe mit Rabatt und zwei Steuersätzen, Sammelrechnung, Behörde mit Leitweg-ID, Storno/Gutschrift, Kleinunternehmer – alle akzeptiert
- 13 Manipulationsversuche direkt auf der Datenbank und über die API: alle blockiert. Admin-Manipulation an den Triggern vorbei wird von der Hash-Prüfung erkannt.

---

## Einrichtung (ca. 30 Minuten)

### 1. Supabase-Projekt anlegen
1. Auf [supabase.com](https://supabase.com) registrieren → **New project**
2. Region: **Frankfurt (eu-central-1)** (DSGVO)
3. Datenbank-Passwort sicher notieren

### 2. Datenbank einrichten
Im Supabase-Dashboard → **SQL Editor** → **New query**:
1. Inhalt von `supabase/migrations/001_schema.sql` einfügen → **Run**
2. Inhalt von `supabase/migrations/002_storage.sql` einfügen → **Run** (Ablage für PDFs und Lieferscheine)
3. Inhalt von `supabase/migrations/003_erechnung_import.sql` einfügen → **Run** (E-Rechnungs-Eingang)
4. Inhalt von `supabase/migrations/004_bank.sql` einfügen → **Run** (Bankabgleich)
5. Inhalt von `supabase/migrations/005_versand.sql` einfügen → **Run** (E-Mail-Versand)
6. Inhalt von `supabase/migrations/006_datev.sql` einfügen → **Run** (DATEV-Export)
7. Inhalt von `supabase/migrations/007_datenuebernahme.sql` einfügen → **Run** (Datenübernahme)
   Danach `008_hu_abrechnung.sql` → **Run** (HU-Abrechnung) und `009_checkin.sql` → **Run** (Check-in, Fotos, Freigabe) und `010_paket1.sql` → **Run** (Mahnwesen, Skonto, Reifenangebote, Pakete) und `011_kunden_binden.sql` → **Run** (Erinnerungen, Bewertungen, Kundenportal) und `012_paket3.sql` → **Run** (Posteingang, Inventur, Ladenhüter) und `013_offline_push.sql` → **Run** (Meldungen, Push) und `014_chat.sql` → **Run** (Chat, Assistent) und `015_stufe1.sql` → **Run** (Zeiterfassung, Nachkalkulation, Datensicherung) und `016_stufe2.sql` → **Run** (Terminplan, Online-Buchung, Aktionstage, Bestellungen)
8. Danach **alle weiteren Dateien ab `017_…` der Reihe nach** bis zur höchsten Nummer (derzeit `120_portal_name.sql`) einfügen → **Run**. Jede Datei ist mehrfach ausführbar.

**Update einer bestehenden Installation:** Schritt-für-Schritt mit Prüfliste in [TEST-SUPABASE.md](TEST-SUPABASE.md); `supabase/pruefen.sql` zeigt im SQL-Editor, ob alles eingespielt ist. Kurz: Nur die Migrationen einspielen, die seit dem letzten Update neu sind (der Reihe nach), danach die Edge Functions neu deployen und den neuen `dist`-Ordner hochladen.

### 3. Benutzer anlegen – WICHTIG
1. **Authentication → Sign In / Providers → Email**: **„Allow new users to sign up“ AUSSCHALTEN**.
   Sonst könnte sich jeder registrieren und deine Daten sehen.
2. **Authentication → Users → Add user**: deine E-Mail und ein Passwort (Haken „Auto Confirm User“)
3. **Mitarbeiter-Freischaltung (ab Migration 054):** Das erste angelegte Konto ist automatisch freigeschaltet. Jedes weitere Konto (Add user wie oben) sieht erst Daten, wenn ein freigeschalteter Mitarbeiter es in der App unter **Einstellungen → Zugänge** freischaltet. Bis dahin zeigt die App „Noch nicht freigeschaltet“. Bei einem Update werden alle bereits vorhandenen Konten automatisch übernommen.
   Dort lassen sich Konten auch wieder **sperren** (z. B. wenn jemand den Betrieb verlässt) – das eigene Konto nicht.
   **Notfall** (niemand mehr freigeschaltet) – im SQL-Editor:
   ```sql
   insert into mitarbeiter_zugang (user_id, email) select id, email from auth.users where email = 'deine@adresse.de';
   ```
   **Rechte je Mitarbeiter (ab 096):** Einstellungen → Zugänge → „Rechte“. Ein Chef kreuzt je Konto an: Rechnungen, Bank, Einkauf, Lager, Preise, Löschen, Einstellungen, oder nimmt eine Vorlage (Werkstatt, Lager, Büro, Alles). Vorhandene Konten behalten alles, neue beginnen ohne diese Rechte. Durchgesetzt wird es in der Datenbank. Grenze: Wer Kunden sieht, kann deren Kundenportal-Link öffnen, und dort stehen die Rechnungen dieses Kunden.

   **Chef-Rechte und Zwei-Faktor (ab 065):** Alle beim ersten Einspielen freigeschalteten Konten sind Chef, spätere sind Mitarbeiter. Nur Chefs verwalten Zugänge und ändern Bankverbindung, Steuer- und Firmenangaben. Zwei-Faktor richtest du unter Einstellungen → Zugänge und Sicherheit ein und kannst sie dort zur Pflicht machen. **Handy verloren (ab 107):** beim Anmelden auf „Handy verloren?“ tippen und einen ausgedruckten Notfall-Code eingeben. Ohne Codes: Supabase → Authentication → Users → Konto → Faktor entfernen. **Inhaber-Konto (ab 107):** Unter Zugänge und Sicherheit schützt der Chef sein Konto; niemand kann es dann sperren, herabstufen oder löschen.

#### „Passwort vergessen“ einschalten

In Supabase unter **Authentication → URL Configuration** die Adresse der App als **Site URL** eintragen (z. B. `https://deine-app.netlify.app`). Sonst führt der Link aus der Mail ins Leere. Der eingebaute Mailversand von Supabase ist nur zum Testen gedacht; für den Betrieb unter **Authentication → Emails → SMTP Settings** das eigene Postfach eintragen.

### 4. App konfigurieren
1. [Node.js](https://nodejs.org) installieren (LTS-Version)
2. Im Ordner `werkstatt-app` die Datei `.env.example` kopieren und in `.env` umbenennen
3. Werte aus Supabase → **Project Settings → API** eintragen:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...   (der "anon public" Key)
   ```
4. Im Terminal im Ordner `werkstatt-app`:
   ```bash
   npm install
   npm run dev
   ```
5. Im Browser `http://localhost:5173` öffnen → anmelden → Firmendaten eintragen

### 5. Online stellen (für Tablet/Handy in der Halle)
```bash
npm run build
```
Den Ordner `dist` z. B. bei [Netlify](https://app.netlify.com/drop) per Drag & Drop hochladen. Danach läuft die App unter einer eigenen Adresse auf jedem Gerät.

Der Build legt eine Datei `dist/_headers` mit Sicherheits-Headern bei (Content-Security-Policy nur für die eigene Supabase-Adresse, Schutz gegen Einbetten in fremde Seiten/Clickjacking, `nosniff`). Netlify und Cloudflare Pages übernehmen sie automatisch. Bei anderem Hosting (z. B. Webspace bei IONOS/Strato) diese Header bitte im Hosting-Panel bzw. per `.htaccess` setzen. Nach einem Wechsel der Supabase-Adresse neu bauen, sonst blockiert die CSP die Verbindung.
Die Daten bleiben in Supabase, und ohne Login kommt niemand rein.

### 6. Lieferschein-Auslesen per Claude (optional)
Braucht einen API-Schlüssel von [console.anthropic.com](https://console.anthropic.com) und die [Supabase CLI](https://supabase.com/docs/guides/cli):
```bash
supabase login
supabase link --project-ref DEIN-PROJEKT-REF
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
supabase functions deploy lieferschein-lesen
```
Der Schlüssel liegt nur auf dem Server und nie im Browser.

### 7. E-Mail-Versand einrichten

Rechnungen gehen direkt aus der App raus: PDF plus E-Rechnung (XRechnung) als Anhang, mit Versandprotokoll an jeder Rechnung.

**Variante A – über dein Gmail-Postfach** (am einfachsten):
1. Im Google-Konto die **Bestätigung in zwei Schritten** einschalten (falls noch nicht aktiv).
2. Google-Konto → Sicherheit → **App-Passwörter** → neues App-Passwort „Werkstatt-App“ erstellen (16 Zeichen).
3. Im Terminal:
   ```bash
   supabase secrets set SMTP_HOST=smtp.gmail.com SMTP_PORT=465 \
     SMTP_USER=deine@gmail.com SMTP_PASS="abcd efgh ijkl mnop" \
     MAIL_FROM_NAME="Kfz-Service Muster GmbH"
   supabase functions deploy mail-senden
   ```
   **Wichtig: Port 465 verwenden.** Supabase sperrt ausgehend die Ports 25 und 587.
4. In der App: Einstellungen → **„Test-Mail an mich senden“**.

Gesendete Mails liegen danach auch in deinem Gmail-Ordner „Gesendet“. Andere Postfächer (IONOS, Strato, web.de, eigene Domain) funktionieren genauso mit ihrem SMTP-Server und Port 465.

**Variante B – Resend** (eigene Absender-Domain, für viele Mails):
```bash
supabase secrets set RESEND_API_KEY=re_... MAIL_FROM=rechnung@deine-domain.de MAIL_FROM_NAME="Kfz-Service Muster GmbH"
supabase functions deploy mail-senden
```

**Bestätigungen an Kunden** (Online-Freigabe und Widerruf, nutzt dieselben Mail-Secrets):
```bash
supabase functions deploy kunden-bestaetigung --no-verify-jwt
```
Danach in der App unter Datenschutz → „Impressum und Hinweise“ einschalten. Die Texte vorher rechtlich prüfen lassen.

### 8. Für den Partnerbetrieb
Schritte 1–7 mit **seinem eigenen** Supabase-Konto wiederholen. Ist er Kleinunternehmer, setzt er in den Einstellungen den Haken „Kleinunternehmer“. Dann wird keine USt berechnet, und auf der Rechnung steht der § 19-Hinweis.
Bei dir legst du ihn als Kunde mit Haken **Kooperationspartner** an.

---

### 9. Nächtliche Datensicherung

Jede Nacht entsteht eine vollständige Sicherung im privaten Speicherbereich `sicherung` deines Supabase-Projekts (90 Tage aufbewahrt). Dort hilft sie aber nicht, wenn das Supabase-Konto weg ist. Deshalb zusätzlich die **Kopie außer Haus** einrichten.

> Noch nicht gegen ein echtes Supabase-Projekt und einen echten Speicheranbieter getestet. Nach dem Einrichten Schritt 5 und einmal das Wiederherstellen ausprobieren.

1. Migration 076 einspielen, dann hochladen: `supabase functions deploy datensicherung --no-verify-jwt`
2. Secrets setzen (Supabase → Edge Functions → Secrets):
   - `SICHERUNG_KEY`: langes Zufallswort, **mindestens 32 Zeichen**, schützt den Aufruf. Erzeugen mit `openssl rand -hex 24`. Ist er kürzer, verweigert die Function jeden Aufruf (Antwort 503).
   - `SICHERUNG_PASSWORT`: mindestens 12 Zeichen, verschlüsselt die Dateien. **Getrennt aufbewahren** (Passwortmanager und Ausdruck im Tresor). Ohne Passwort gibt es keine Wiederherstellung. Für die Kopie außer Haus ist es Pflicht.
   - `SICHERUNG_TAGE`: optional, Standard 90
3. Erweiterungen `pg_cron` und `pg_net` einschalten (Database → Extensions). Den Schlüssel im SQL-Editor verschlüsselt ablegen und die Abfrage danach löschen, damit er nicht im Verlauf stehen bleibt:
   ```sql
   select vault.create_secret('<SICHERUNG_KEY>', 'sicherung_key');
   ```
4. Zeitplan anlegen. Er ersetzt einen älteren mit demselben Namen:
   ```sql
   select cron.schedule('datensicherung', '*/2 0-4 * * *', $$
     select net.http_post(
       url := 'https://<DEIN-PROJEKT>.supabase.co/functions/v1/datensicherung',
       headers := jsonb_build_object('x-sicherung-key', (select decrypted_secret from vault.decrypted_secrets where name = 'sicherung_key')),
       timeout_milliseconds := 120000)
   $$);
   ```
   Der Aufruf kommt nachts alle zwei Minuten, weil Supabase einer Function nur zwei Sekunden Rechenzeit gibt. Jeder Aufruf sichert ein Stück. Ist die Nacht fertig, tun die übrigen nichts. **Ein alter Zeitplan mit nur einem Aufruf je Nacht reicht nicht mehr.**
5. Einmal von Hand ausprobieren (im Terminal):
   ```bash
   while curl -s -w '\n' -X POST https://<DEIN-PROJEKT>.supabase.co/functions/v1/datensicherung -H "x-sicherung-key: <SICHERUNG_KEY>" | tee /dev/tty | grep -q '"ok":true,"fertig":false'; do sleep 5; done
   ```
   Am Ende steht `"fertig":true`, sonst der Grund. War die Sicherung heute schon fertig, beginnt ein einzelner Aufruf mit `?neu=1` hinter der Adresse eine neue; danach den Befehl oben wiederholen.
6. Kontrolle: **Einstellungen → Datensicherung** zeigt die letzte Nacht und die letzte Kopie außer Haus. Bleibt eine aus oder schlägt fehl, erscheint eine Meldung und eine Aufgabe auf der Übersicht.

#### Kopie außer Haus

Die Dateien werden verschlüsselt, bevor sie Supabase verlassen. Der Anbieter sieht nur unlesbare Daten. Es geht jeder Speicher mit S3-Schnittstelle, zum Beispiel **Backblaze B2**:

1. Konto anlegen und dabei die Region **EU Central** wählen. Sie lässt sich später nicht ändern. Zwei-Faktor-Anmeldung einschalten, ein anderes Passwort als bei Supabase nehmen und eine Kostengrenze mit Warnung setzen.
2. Bucket anlegen: **Private**, **Object Lock** einschalten. Danach eine Standard-Aufbewahrung von 30 Tagen eintragen, erst sie schützt die Dateien. In dieser Zeit kann niemand sie löschen, auch du nicht.
3. Lifecycle-Regel: Dateien nach 180 Tagen verstecken, einen Tag später löschen. Damit verschwinden auch gelöschte Kundendaten.
4. Application Key anlegen, nur für diesen Bucket, Zugriff **Write Only**. So kann ein gestohlener Schlüssel nichts lesen.
5. Diese Secrets bei Supabase eintragen:

   | Secret | Inhalt |
   |---|---|
   | `SICHERUNG_S3_ADRESSE` | Endpoint des Buckets mit `https://` davor, z. B. `https://s3.eu-central-003.backblazeb2.com` |
   | `SICHERUNG_S3_BUCKET` | Name des Buckets |
   | `SICHERUNG_S3_ID` | `keyID` |
   | `SICHERUNG_S3_SCHLUESSEL` | `applicationKey` (wird nur einmal angezeigt) |
   | `SICHERUNG_S3_REGION` | nur nötig, wenn die Region nicht in der Adresse steht |

6. Vertrag zur Auftragsverarbeitung mit dem Anbieter abschließen und ihn in deine Datenschutz-Unterlagen aufnehmen.

Backblaze ist ein US-Unternehmen mit Rechenzentrum in der EU. Wer einen deutschen Anbieter möchte, nimmt z. B. Hetzner Object Storage. Dort gelten Schlüssel für das ganze Projekt, also ein eigenes Projekt nur für die Sicherung anlegen.

Gut zu wissen:
- **Aufbewahrung:** Sicherungen der letzten 90 Tage sind vollständig. Älteren (bis 180 Tage) können Fotos oder Belege fehlen.
- **Fotos und Belege:** Sie gehen nur einmal hinaus und werden rechtzeitig erneuert. Ist die Kopie außer Haus eingerichtet, liegen sie nicht noch einmal im Bereich `sicherung`. Ohne sie sichert die Nacht die Rechnungs-PDFs und Belege aus dem Speicherbereich `belege` **nicht**.
- **Neues Passwort oder neuer Bucket:** Alles geht von selbst noch einmal hinaus. Ältere Sicherungen brauchen weiter das alte Passwort, also beide aufheben.
- **Bucket von Hand geleert:** Im SQL-Editor `delete from werkstatt_intern.sicherung_kopie;` ausführen, sonst fehlen die Fotos.

**„Sicherung jetzt erstellen“** in der App bleibt sinnvoll, etwa vor einem Update. Bei mehreren hundert MB Fotos kommt der Browser an seine Grenze, dann zählt die Nachtsicherung.

#### Üben (einmal nach dem Einrichten, dann jedes Jahr)

1. Supabase → **Storage → sicherung → saetze** → Ordner der Nacht öffnen, alle Dateien markieren und herunterladen.
2. `npm run sicherung-ueben` starten und das Sicherungspasswort eingeben. Der Befehl sucht die Dateien im Ordner „Downloads“ und spielt sie in eine leere Wegwerf-Datenbank im Arbeitsspeicher ein. Es wird nichts entschlüsselt gespeichert und nichts bei Supabase verändert.

#### Wiederherstellen

Zurückspielen geht nur in ein **leeres** Projekt. In eine Datenbank mit Kunden, Aufträgen, Rechnungen oder Zahlungen schreibt das Skript nichts.

1. Neues Supabase-Projekt anlegen und alle Migrationen einspielen (Schritte 1–3 oben), eigenes Konto anlegen.
2. Im Projektordner das Skript starten. Es prüft die Dateien, fragt nach dem Passwort und schreibt den Ordner `wiederherstellung/`:
   - Datei aus der App: `node scripts/wiederherstellen.mjs <sicherung.zip>`
   - Kopie außer Haus: `node scripts/wiederherstellen.mjs --speicher`. Dafür beim Anbieter einen eigenen Schlüssel mit Leserecht anlegen und danach wieder löschen. Das Skript zeigt die letzten zehn Nächte zur Auswahl. Steht die Region nicht in der Adresse, `SICHERUNG_S3_REGION=<Region>` davorschreiben.
   - Heruntergeladener Bereich `sicherung`: `node scripts/wiederherstellen.mjs <ordner>`. Im Ordner müssen `saetze/` und `anlagen/` liegen.
3. Einspielen mit `psql` (Mac: `brew install libpq`). Die Adresse steht in Supabase unter **Connect**: `psql "<Verbindungsadresse>" -v ON_ERROR_STOP=1 -f wiederherstellung/daten.sql`. Entweder kommt alles an oder nichts. Am Ende steht, ob die Prüfkette der Rechnungen stimmt.
4. Belege: die Ordner aus `wiederherstellung/belege/` in Supabase unter **Storage → belege** hochladen, Ordnernamen beibehalten.
5. Den Ordner `wiederherstellung/` löschen, er enthält unverschlüsselte Kundendaten.

**Sicherungen von vor Migration 076** haben Beträge wie `165.40` als `165.4` gespeichert. Die Werte stimmen, aber nach dem Zurückspielen meldet die Prüfkette die Rechnungen als verändert. Deshalb nach dem Update eine neue Sicherung machen.

Konten und Sicherheitseinstellungen kommen nicht aus der Sicherung: Mitarbeiter neu anlegen und freischalten, Zwei-Faktor-Pflicht und Zugangszeiten neu setzen. Einmal im Jahr mit einem Testprojekt üben.

## Täglicher Ablauf

**Kunde kommt:** Kunden & Fahrzeuge → Kennzeichen suchen → „Auftrag“ → Teile und Arbeitszeit eintragen → „Fertig“ → „Rechnung erstellen“ → prüfen → **Festschreiben** → PDF drucken oder mailen

**Lieferung kommt:** Wareneingang → **E-Rechnung importieren** (XML oder ZUGFeRD-PDF) → Zuordnung prüfen → **Ins Lager buchen**. Ohne E-Rechnung: Neu → PDF auslesen oder Artikel suchen.

**Der Partnerbetrieb bekommt deine Monatsrechnung:** Er importiert deine E-Rechnung (XML) bei sich unter Wareneingang. Öl, Reifen und Teile landen direkt in seinem Lager, deine Mitarbeitsstunden als Fremdleistung.

**Der Partnerbetrieb nimmt Öl/Reifen:** Kooperation → Artikel suchen → Menge eintragen. Der Preis ist automatisch EK + Aufschlag. Am Monatsende: **Monat abrechnen** → Festschreiben

**Rechnung verschicken:** Rechnung festschreiben → **„✉️ Per E-Mail senden“** → Text prüfen → Senden. Bei Geschäftskunden hängt die E-Rechnung (XML) automatisch mit dran. Überfällige Rechnungen haben einen Knopf **„Zahlungserinnerung“**.

**Geld kommt:** Einmal pro Woche den Kontoauszug als CAMT oder CSV exportieren → Bank → **Kontoauszug importieren** → „Alle sicheren zuordnen“ → den Rest von Hand zuordnen oder ignorieren (Miete, Gebühren). Bar- und Kartenzahlungen weiter direkt an der Rechnung erfassen.

**Monatlich:** Steuerberater (DATEV) → Vormonat → **„DATEV-Paket herunterladen“** → ZIP an den Steuerberater schicken. Einmal im Monat unter Einstellungen „Hash-Kette prüfen“.

**Als App aufs Handy:** Die Adresse deiner App im Handy-Browser öffnen → iPhone: Teilen → „Zum Home-Bildschirm“; Android/Chrome: Menü → „App installieren“. Sie startet direkt in der Halle-Ansicht. Für den Freigabe-Link muss die App über eine öffentliche Adresse erreichbar sein (z. B. Netlify/Vercel, siehe oben).

**Check-in:** Kunde kommt → Halle → Check-in → Kennzeichen → Fotos & Zustand → Auftrag → Kunde unterschreibt auf dem Handy → Protokoll per Mail. Findest du bei der Arbeit etwas: „Freigabe anfragen“ → Link per WhatsApp oder Mail.

**Rechnungs-Postfach einrichten:**
1. Eigene Adresse anlegen, z. B. `rechnung@deine-firma.de` (bei Gmail: App-Passwort erzeugen; IONOS: `imap.ionos.de`, Strato: `imap.strato.de`).
2. Im Terminal: `supabase secrets set IMAP_HOST=imap.gmail.com IMAP_PORT=993 IMAP_USER=rechnung@deine-firma.de IMAP_PASS=app-passwort IMAP_ZIELORDNER=Importiert`
3. `supabase functions deploy postfach-abrufen`
4. Automatisch alle 30 Minuten: Supabase → Integrations → Cron → neuer Job → Typ „Supabase Edge Function“ → `postfach-abrufen`, Zeitplan `*/30 * * * *`, **Header `Authorization: Bearer <service_role-Schlüssel>`** (Project Settings → API). Ohne diesen Header wird der Aufruf abgewiesen – der öffentliche anon-Schlüssel reicht bewusst nicht. Sonst einfach im Posteingang auf „Postfach abrufen“ drücken.
5. Lieferanten die neue Adresse für Rechnungen mitteilen.

**Sicherheit der Edge Functions (ab Stand 419):** `mail-senden`, `lieferschein-lesen`, `postfach-abrufen` und `push-senden` prüfen selbst, ob ein echter Benutzer angemeldet ist (Cron/Webhook: Service-Schlüssel). Vorher genügte der öffentliche anon-Schlüssel aus dem Frontend – damit hätte jeder Mails über das Firmenpostfach verschicken können. **Bestehende Installationen: alle Funktionen neu bereitstellen** (`supabase functions deploy mail-senden lieferschein-lesen postfach-abrufen push-senden`) und Cron/Webhook wie oben mit Service-Schlüssel versehen.

**Google Kalender im Terminplan einrichten:**
1. Migration 115 einspielen, dann `supabase functions deploy kalender-abrufen --no-verify-jwt` (die Funktion prüft selbst, wer aufruft; eigene Secrets braucht sie nicht).
2. In der App: Terminplan → Buchung einrichten → Google Kalender → „+ Kalender verbinden“ und die „Privatadresse im iCal-Format“ aus den Google-Einstellungen einfügen. Die Adresse gilt wie ein Passwort und wird danach nirgends mehr angezeigt.
3. Die App holt neue Termine, wenn jemand den Terminplan öffnet (höchstens alle zehn Minuten). Soll der Kalender auch ohne offene App die Online-Buchung sperren, zusätzlich alle 15 Minuten abrufen. Voraussetzung ist `dienst_url` im Vault wie bei den Push-Nachrichten:
   ```sql
   select cron.schedule('kalender', '*/15 * * * *', $$
     select net.http_post(url := werkstatt_intern.dienst_geheimnis('dienst_url') || '/kalender-abrufen', body := '{}'::jsonb,
       headers := jsonb_build_object('content-type', 'application/json', 'x-dienst-key', werkstatt_intern.dienst_geheimnis('dienst_key')), timeout_milliseconds := 30000)
     where exists (select 1 from werkstatt_intern.kalender_quelle where aktiv)
   $$);
   ```

**Terminerinnerung am Vortag (automatisch per E-Mail):** Von Hand geht es ohne Einrichtung unter Terminplan → Erinnern.
1. Migration 116 einspielen, `mail-senden` muss eingerichtet sein (dieselben Secrets). Dann `supabase functions deploy termin-erinnern --no-verify-jwt`.
2. In der App: Einstellungen → Kunden und E-Mail → „Kunden am Vortag von selbst per E-Mail erinnern“ einschalten.
3. Zeitplan (nachmittags, mehrere Läufe für Nachzügler; doppelt verschickt wird nichts). Voraussetzung ist `dienst_url` im Vault wie bei den Push-Nachrichten:
   ```sql
   select cron.schedule('termin-erinnern', '*/20 14-16 * * *', $$
     select net.http_post(url := werkstatt_intern.dienst_geheimnis('dienst_url') || '/termin-erinnern', body := '{}'::jsonb,
       headers := jsonb_build_object('content-type', 'application/json', 'x-dienst-key', werkstatt_intern.dienst_geheimnis('dienst_key')), timeout_milliseconds := 60000)
     where exists (select 1 from firma where termin_erinnerung)
   $$);
   ```

**KI-Assistent einrichten:** braucht nur den Claude-Schlüssel, der für das Lieferschein-Auslesen ohnehin gesetzt ist (`ANTHROPIC_API_KEY`). Dann `supabase functions deploy assistent` – fertig.

**Push-Nachrichten einrichten:**
1. `node scripts/push-schluessel.mjs https://adresse-der-app`: erzeugt das Schlüsselpaar, trägt den öffentlichen in `.env.local` ein und legt drei Zeilen in die Zwischenablage.
2. Supabase → Edge Functions → Secrets: ins Feld „Name“ klicken, cmd+V, Save. Der private Schlüssel steht nirgends sonst.
3. App neu bauen und hochladen.
4. `supabase functions deploy push-senden --no-verify-jwt` (die Funktion prüft selbst; mit den neuen Schlüsselarten von Supabase würde die Vorprüfung auch die App abweisen).
5. Migration 102 einspielen und einmal die Adresse hinterlegen: `select vault.create_secret('https://<projekt>.supabase.co/functions/v1', 'dienst_url');` **Keinen Webhook im Dashboard anlegen**, sonst käme jede Nachricht doppelt.
6. Am Handy: App installieren (iPhone: Teilen → „Zum Home-Bildschirm“, ab iOS 16.4), dann Einstellungen → „Auf diesem Gerät aktivieren“ → „Test-Nachricht“.

**Scanner am Handy:** Android/Chrome scannt live mit der Kamera. Auf dem iPhone läuft es auch, notfalls über „📷 Foto statt Kamera“. Ein USB- oder Bluetooth-Handscanner funktioniert überall, wo ein Suchfeld oder das Code-Feld ist.

**Einmal pro Woche:** Übersicht → „Mahnungen fällig“, „Skonto möglich“ und „Kunden erinnern“ abarbeiten, im Reifenhotel die Reifenangebote rausschicken (am besten vor der Wechselsaison).

**Zum 1.1. und 1.7.:** Basiszinssatz in den Einstellungen prüfen (bundesbank.de).

**HU/AU:** Wenn die Sammelrechnung von DEKRA/GTÜ kommt → HU-Abrechnung → PDF einlesen → Zuordnung prüfen → Übernehmen. Danach die Aufträge wie gewohnt abrechnen.

**Umstieg vom alten Programm:** Datenübernahme → zuerst Kunden (mit Fahrzeugen), dann Artikel. Bestände am besten am Tag der Inventur übernehmen. Die Beispieldateien im Ordner `beispieldateien/` zeigen, wie eine CSV aussehen kann.

**Erstes Mal DATEV:** Vom Steuerberater Beraternummer, Mandantennummer, Kontenrahmen (SKR 03 oder 04) und Beginn des Wirtschaftsjahrs erfragen und unter „Steuerberater (DATEV)“ eintragen. Den ersten Export soll er in einen Testmandanten einlesen und die Konten bestätigen.

---

## GoBD – was abgesichert ist und was du noch tun musst

**Abgesichert (in der Datenbank, nicht umgehbar über die App oder die API):**
- Festgeschriebene Rechnungen und ihre Positionen können nicht geändert, gelöscht oder ergänzt werden
- Korrektur nur per Storno-Rechnung
- Rechnungsnummern lückenlos (RE-2026-00001 …)
- Hash-Kette: Jede nachträgliche Änderung wird erkannt, auch durch den Admin
- Kundendaten werden beim Festschreiben eingefroren
- PDF wird beim Festschreiben unveränderbar archiviert (mit SHA-256)
- Lagerbewegungen, Zahlungen und das Änderungsprotokoll können nur ergänzt werden

**Musst du organisatorisch erledigen:**
1. **Verfahrensdokumentation** schreiben (2–5 Seiten: wer erfasst was, wie wird gesichert). Diese README ist die technische Grundlage.
2. **Backups:** Nachtsicherung mit Kopie außer Haus einrichten (Einrichtung, Schritt 9). Je nach Supabase-Tarif gibt es automatische Backups. Zusätzlich einmal im Monat in Supabase unter Database → Backups sichern bzw. per `pg_dump` exportieren und den CSV-Export aufheben. Aufbewahrungsfrist: 10 Jahre.
3. **Barzahlungen:** Ins Kassenbuch eintragen. Die App ist **keine Kasse**. Wer elektronisch bar kassiert, braucht eine TSE.
4. **Steuerberater** einmal draufschauen lassen, bevor die erste echte Rechnung rausgeht.
5. **E-Rechnung:** Für Geschäftskunden auf „E-Rechnung (XML)“ klicken und die XML mitschicken. Ab 2028 ist das bei B2B Pflicht. Dafür braucht der Kunde eine E-Mail-Adresse in den Stammdaten.

---

## Projektstruktur

```
werkstatt-app/
├── src/
│   ├── App.jsx              Navigation, Login, Firmen-Kontext
│   ├── ui.jsx               Bausteine (Tabellen, Formulare, Modals, Suche)
│   ├── Positionen.jsx       Positions-Editor (Aufträge, Rechnungen, Kooperation)
│   ├── pages/               eine Datei je Bereich
│   └── lib/
│       ├── pdf.js           Rechnungs-PDF
│       ├── xrechnung.js     E-Rechnung (XRechnung 3.0 / CII)
│       ├── rechnungsdaten.js
│       ├── daten.js         gemeinsame Abfragen
│       └── format.js
└── supabase/
    ├── migrations/001_schema.sql    Datenbank mit allen GoBD-Sicherungen
    ├── migrations/002_storage.sql   Belegablage
    ├── functions/lieferschein-lesen Claude-Auslesen (Edge Function)
    └── test.sql                     Datenbanktest inkl. Manipulationsversuche
```

Weitere Dokumente: [Checkliste vor dem Echtbetrieb](CHECKLISTE.md) · [Entwicklungsstände](ENTWICKLUNG.md) · [ältere Stände](VERSIONEN.md) · [Testfälle](TESTFAELLE.md) · [Migrationen testen](TEST-SUPABASE.md) · [Wiederherstellen](RESTORE.md)
