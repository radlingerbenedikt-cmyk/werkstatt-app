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
| **Bank** | Kontoauszug importieren (CAMT.053-XML oder CSV von Sparkasse, Volksbank, DKB u. a.). Zahlungseingänge werden über Rechnungsnummer, Betrag und Name den offenen Rechnungen zugeordnet und als Zahlung gebucht. Ausgänge werden Lieferantenrechnungen zugeordnet. Eindeutige Treffer lassen sich mit einem Klick übernehmen, Doppelimporte werden erkannt. Überzahlung und doppelte Zuordnung blockiert die Datenbank. Bankdaten sind unveränderbar, Zuordnungen werden per Gegenbuchung aufgehoben. |
| **Reifenhotel** | Einlagern mit Lagerplatz, Profiltiefe je Rad, DOT, Felge, RDKS. Warnung bei knappem Profil (Verkaufschance), Auslagern |
| **Kooperation** | Monatlicher Sammelauftrag für den Partnerbetrieb: Öl, Reifen, Teile (automatisch EK + Kooperationsaufschlag), deine Mitarbeitsstunden. „Monat abrechnen“ erstellt die Sammelrechnung. Verdienst je Kategorie und Verlauf |
| **Kunden & Fahrzeuge** | Suche nach Name, Telefon oder Kennzeichen/FIN, Fahrzeughistorie, Aufträge, Rechnungen und Reifen je Kunde |
| **Artikel & Lager** | Bestand live, Lagerwert, Mindestbestand, Inventur, Korrektur, Eigenverbrauch, Bewegungshistorie |
| **Wareneingang** | **E-Rechnungen von Lieferanten importieren** (XRechnung als XML in CII oder UBL, ZUGFeRD/Factur-X als PDF): Lieferant und Artikel werden automatisch zugeordnet, Dubletten blockiert, das Original-XML wird unveränderbar archiviert. Alternativ Lieferschein von Hand erfassen oder **PDF/Foto per Claude auslesen lassen** |
| **Steuerberater (DATEV)** | Export im DATEV-Format (EXTF 700): Buchungsstapel mit den Ausgangsrechnungen, Debitoren-Stammdaten, alle Rechnungs-PDFs und E-Rechnungen als ZIP. Optional mit Zahlungseingängen und Lieferantenrechnungen. SKR 03 oder SKR 04, Konten anpassbar, Kleinunternehmer möglich. Nicht festgeschrieben, Protokoll und Warnung bei Doppelexport. |
| **Datenübernahme** | Kunden (mit Fahrzeugen), Fahrzeuge und Artikel per CSV aus dem alten Programm übernehmen (Centro Faktura, RepDoc, Excel). Spalten werden automatisch erkannt, Namen und Adressen aufgeteilt, Dubletten erkannt, Anfangsbestände als Inventur gebucht. Vorhandene Daten überspringen oder aktualisieren. |
| **Check-in & Halle (Handy)** | Fahrzeugannahme am Handy: Kennzeichen/Fahrzeugschein fotografieren (KI liest aus), Hinweise (HU fällig, Reifen eingelagert, offene Rechnung), Tacho-Foto, Tank, Warnleuchten, 4 Rundum-Fotos, Vorschäden auf der Skizze, Schlüsselfach, Kostengrenze, Unterschrift auf dem Display → Annahmeprotokoll als PDF per Mail. Nach der Unterschrift ist das Protokoll gesperrt. In der Halle: Status, Fotos, Notizen per Sprache, Anrufen/WhatsApp, „abholbereit“-Nachricht. |
| **Digitale Freigabe** | Zusatzarbeit mit Foto und Preis → Kunde bekommt einen Link, gibt ohne Anmeldung frei oder lehnt ab. Freigegebene Arbeit landet automatisch als Position im Auftrag, Entscheidung mit Name und Zeit dokumentiert. |
| **Mahnwesen** | Überfällige Rechnungen in 3 Stufen: Zahlungserinnerung (kostenlos) → Mahnung → letzte Mahnung. Gebühren, Verzugszinsen (Basiszinssatz + 5 bzw. + 9 Punkte) und bei Geschäftskunden die 40-€-Pauschale werden ausgerechnet. Schreiben als PDF-Brief, per Mail mit Rechnung im Anhang. Mahnungen sind nicht löschbar (Nachweis). |
| **Skonto-Wächter** | Skonto je Lieferant (z. B. 2 % in 10 Tagen) oder automatisch aus der E-Rechnung. Übersicht, wo du wie viel sparst und bis wann – rot, wenn's knapp wird. Bankabgleich erkennt auch den Betrag mit Skonto. |
| **Durchsicht mit Piktogrammen** | Beim Check-in oder auf der Bühne ankreuzen: in Ordnung, bald, jetzt nötig (31 Punkte, Reifen mit mm). Aus jedem Befund wird ein Angebot; der Kunde sagt Ja, überlegt noch (Link zum Freigeben) oder Nein. Vorschläge aus der Fahrzeughistorie, eigene Standardpreise unter Pakete |
| **Reifen-Zusatzverkauf** | Eingelagerte Reifen mit wenig Profil (< 3 mm Sommer, < 4 mm Winter) oder älter als 6 Jahre (DOT) → Angebot per Mail/WhatsApp mit passenden Reifen aus deinem Sortiment inkl. Montagepreis. Hinweis auch beim Check-in. |
| **Festpreis-Pakete** | Ölwechsel, Klimaservice, Räderwechsel … einmal anlegen, mit einem Klick in den Auftrag (auch beim Check-in). Mit Festpreis: eine Preiszeile, Teile mit 0 € darunter – Lager und Rohertrag stimmen trotzdem. |
| **Kunden binden** | Erinnerungen an HU (6 Wochen vorher), Reifenwechsel (Winterreifen eingelagert → Okt–Dez, Sommerreifen → März–Mai) und Inspektion (seit 11 Monaten nicht da). Einzeln per WhatsApp/Anruf oder gesammelt per E-Mail mit Vorschau; niemand wird doppelt erinnert. Bewertungsanfrage ein paar Tage nach der Rechnung (Google-Link), Rundmails für Aktionen mit Filter (Marke, Einlagerung, letzter Besuch). Abmelden jederzeit, alles im Verlauf. |
| **Kundenportal** | Persönlicher Link je Kunde (ohne Passwort): Auto-Status in der Werkstatt, offene Freigaben, Fahrzeuge mit HU-Termin, eingelagerte Reifen, Rechnungen als PDF, Kontakt & Bewertung, Erinnerungen abbestellen. Link kann jederzeit neu erzeugt werden (alter wird ungültig). |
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
8. Danach **alle weiteren Dateien ab `017_…` der Reihe nach** bis zur höchsten Nummer (derzeit `094_kein_veralteter_stand.sql`) einfügen → **Run**. Jede Datei ist mehrfach ausführbar.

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
   **Chef-Rechte und Zwei-Faktor (ab 065):** Alle beim ersten Einspielen freigeschalteten Konten sind Chef, spätere sind Mitarbeiter. Nur Chefs verwalten Zugänge und ändern Bankverbindung, Steuer- und Firmenangaben. Zwei-Faktor richtest du unter Einstellungen → Zugänge und Sicherheit ein und kannst sie dort zur Pflicht machen. **Handy verloren:** Supabase → Authentication → Users → Konto → Faktor entfernen.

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

**KI-Assistent einrichten:** braucht nur den Claude-Schlüssel, der für das Lieferschein-Auslesen ohnehin gesetzt ist (`ANTHROPIC_API_KEY`). Dann `supabase functions deploy assistent` – fertig.

**Push-Nachrichten einrichten:**
1. Schlüssel erzeugen: `npx web-push generate-vapid-keys`
2. `supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:info@deine-firma.de`
3. Den **öffentlichen** Schlüssel in `.env.local` eintragen: `VITE_VAPID_PUBLIC_KEY=…` und die App neu bauen/hochladen.
4. `supabase functions deploy push-senden`
5. Supabase → Database → Webhooks → neuer Webhook: Tabelle `meldung`, Ereignis INSERT, Typ „Supabase Edge Function“ → `push-senden`, dabei **„Add auth header with service key“** wählen (sonst wird der Aufruf abgewiesen).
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

### Audit-Stand 017 (03.12.2026, noch nicht produktionsfreigegeben)
Migration 017 beschränkt anonyme RPCs auf die öffentlichen Portal-, Freigabe- und Termin-Funktionen und entzieht anonymen Rollen Zugriff auf öffentliche Views. Annahme: Das public-Schema ist ausschließlich für diese Werkstatt-App bestimmt. Demo lädt die Migration mit; ohne Supabase-Rollen ist sie wirkungslos. Keine Änderung an historischen Migrationen oder Belegen.
Mobil: größere Schaltflächen, Eingabeschrift 16 px und flexiblere Statistik-Kacheln. Download-Abbruch beim Ersatzformat wird korrekt gemeldet.
Test: `node --test tests/format.test.js`; Datenbanktest: `supabase/test_017.sql` nach zweimaliger Migration in einer isolierten Supabase-Testdatenbank. Builds und Browserprüfung stehen aus. Siehe AUDIT.md.

### Entwicklungsstand 018 – Festschreibung
Migration `018_gobd_festschreibung.sql` ergänzt versionierte Rechnungs-Hashes (Altbelege v1, neue Festschreibungen v2), sperrt die direkte Vergabe von Rechnungsnummern und serialisiert Positionsänderungen mit der Festschreibung. PDF-Archivmetadaten bleiben bewusst außerhalb des Rechnungs-Hashes. Keine Altbelege werden umgeschrieben. Demo-Migration eingebunden; bestehende Ölwechsel-Musterdaten nutzen den neuen Ablauf bei Neuaufbau.
Vor Produktivbetrieb: Sicherung, Migration zweimal auf Test-PostgreSQL, `supabase/test_018.sql`, Altbeleg-Hash-Vergleich, parallele Festschreibung/Positionsänderung, Build und Browser-Tests. Kein vollständiger GoBD-Nachweis. Voraussetzung: vertrauenswürdiger Eigentümer der SECURITY-DEFINER-Funktionen und kein CREATE-Recht für unprivilegierte Rollen im public-Schema.

### Entwicklungsstand 019 – Betriebssicherheit (nicht produktionsfreigegeben)
Migration 019 serialisiert öffentliche Buchungen und Übernahmen über die Firmenzeile,
begrenzt auch reine E-Mail-Anfragen und verhindert neue negative Lagerabgänge.
Übernahmen ohne freien Arbeitsplatz werden abgelehnt. Die Demo lädt die Migration mit.
Bestehende negative Bestände werden nicht automatisch korrigiert.
Zeit-Helfer verwenden Europe/Berlin; bei doppelter Stunde gilt die frühere,
bei übersprungener Stunde wird um eine Stunde vorwärts verschoben.
Tests: `node --test tests/format.test.js`, `supabase/test_019.sql` (Testdatenbank).
Offen: echte PostgreSQL- und Paralleltests, Demo-Historie, manuelle Planbuchungen,
vollständige Kalender-Zeitzonenprüfung, Offline-Idempotenz, KI-SQL und Storno/USt-Prüfung.

### Entwicklungsstand 020 – Mobile Bedienung
- Übersicht mit vier Schnellzugriffen; Hash-Prüfung nicht als vollständige GoBD-Prüfung bezeichnet.
- Terminplan mit Tagesliste (mobil Standard), Raster und Woche; Kalendergrenzen und Uhrzeiten in Europe/Berlin.
- Tests: `node --test tests/*.test.js` (auch mit TZ=America/Los_Angeles bzw. Asia/Tokyo).
- Keine neue Datenbankfunktion, daher keine Migration oder neuen Musterdaten nötig; Migration 020 bleibt für die nächste DB-Änderung frei.

### Entwicklungsstand 021 – Tagescockpit (SQL-Migration 020)
Migration 020 ergänzt optionale Firmenziele und die lesende RPC `cockpit_tag`. Ziele unter Einstellungen setzen; leer bedeutet nicht festgelegt. Tagesumsatz und verkaufte Stunden beziehen sich auf festgeschriebene Belege inklusive Storno, Zeit auf abgeschlossene Zeitbuchungen im Berliner Kalendertag. AW = 6 Minuten wie in der bestehenden Nachkalkulation. Rohertrag ist kein Gewinn. Demo-Neuaufbau setzt Beispielziele; vorhandene Demo-Daten bleiben unverändert. Tests: `node --test tests/*.test.js`, `supabase/test_020.sql`. Keine Produktionsfreigabe ohne Datenbank- und Browserprüfung.

### Sicherheitsstand 022 (Migration 021)
Freie KI-SQL-Abfragen sind deaktiviert. Der Assistent verwendet sechs feste lesende Abfragen (offene Posten, Monatsumsatz, HU, Lager, Aufträge, Reifenhotel), in Demo und Produktion identisch. Keine Übertragung an den KI-Anbieter über den neuen Client. Alte Edge Function `assistent` ebenfalls neu deployen, damit alte Clients keinen externen KI-Aufruf mehr auslösen. Migration 021 vor Frontend-Update anwenden, zunächst ausschließlich auf Testinstanz. SQL-Test `supabase/test_021.sql` nach zweimaligem Anwenden der Migration ausführen. Freie KI-Fragen und KI-Mailentwürfe sind vorübergehend nicht verfügbar. Kunden- und Team-Chat unverändert. Bestehende Musterdaten werden genutzt. Keine Produktionsfreigabe.

### Aktionstage: Wirtschaftlichkeit (Stand 023)
Unter Terminplan → Aktionstage → Wirtschaftlichkeit planen: Menge, durchschnittlichen Bruttopreis, Materialkosten, Bearbeitungszeit und weitere Tageskosten eingeben. Die Planung verwendet den Firmen-Steuersatz, bei Kleinunternehmern 0 %. Materialkosten ohne abzugsfähige Vorsteuer. Keine Speicherung, keine Belegänderung; vorhandener Demo-Aktionstag nutzbar. Beispiel: 06–18 Uhr, 30-Minuten-Takt, 25 Minuten Bearbeitung, ein Arbeitsplatz, 20 Fahrzeuge à 119 € brutto, 40 € Material, 600 € Tageskosten: 24 Plätze, 1.200 € Deckungsbeitrag, 600 € nach Tageskosten. Preis und Kosten sind Beispielwerte, keine Vorgaben. Tests: `node --test tests/*.test.js`.

### Entwicklungsstand 024 – Aktionstagsplanung
Migration 022 ergänzt fünf Planwerte am Aktionstag und einen Audit-Trigger. Unter Terminplan → Aktionstage → Wirtschaftlichkeit planen lässt sich je Aktionstag ein Szenario speichern. Der Soll-Ist-Vergleich summiert festgeschriebene verknüpfte Rechnungen einschließlich Stornos, unabhängig vom Rechnungsdatum. Keine Aussage über Zahlungseingang oder Ist-Gewinn. Planung benötigt eine Verbindung; keine Offline-Warteschlange. Demo-Seed und SQL-Test `supabase/test_022.sql` ergänzt. SQL-Test und Browserprüfung noch nicht ausgeführt.

### Entwicklungsstand 025 – Ölwechsel-Preisstaffel
Im Aktionstag unter Wirtschaftlichkeit planen → Ölwechsel-Preisstaffel vergleichen: Grundpreis, enthaltene Ölmenge, Mehrliter, Qualitätsaufschlag, Einkaufskosten und Mindestdeckungsbeitrag. Beispiel auf Wunsch laden; keine Firmenvorgaben. Drei Grundpreise vergleichen und Einzelpreis/Material als Durchschnitt in die bestehende Planung übernehmen, danach Planung speichern. Keine Belegänderung, keine neue Migration oder RLS nötig. Preisstaffeldetails bleiben lokal und werden nicht gespeichert. Tests: `node --test tests/*.test.js`. Browserprüfung und Produktionsfreigabe offen.

### Leitstand (026)
Unter Halle → Leitstand: offene Aufträge, Terminüberschreitungen, Plan-/Ist-Zeit und geschätzter Restaufwand. Nur lesend, bestehende RLS und Demo-Daten; offline letzter Stand. Maximal 200 Aufträge mit sichtbarer Begrenzungswarnung. Keine neue Migration. Fehlteile und echte freie Kapazität noch nicht ermittelt.

### Wochenkapazität (Migration 023)
Unter Einstellungen → Arbeitszeit pro Woche die Netto-Anwesenheitsstunden pro Tag speichern (0 = frei, leer = unbekannt). Im Leitstand Wochen wechseln und Planpuffer, Überlastung, erfasste und abgerechnete Stunden sehen. Feiertage und Betriebsruhe zählen als geschlossen; parallele Aufträge addieren sich. Der Puffer ist keine Terminfreigabe. Historische Wochen verwenden die aktuellen Arbeitszeitvorgaben. Rechnungsdatum und Arbeitstag können auseinanderfallen. Offline wird die zuletzt geladene Woche angezeigt. Demo-Neuaufbau enthält eine 35-Stunden-Woche. Test: `node --test tests/*.test.js`, SQL: `supabase/test_023.sql`.

## Unternehmer-Cockpit (028)
Leitstand → Wochenkapazität: Monatskosten, Mindestrohertrag und Wochenkennzahlen. Planwerte unter Einstellungen → Unternehmerplanung. Migration 024 zweimal ausführbar vorgesehen; bestehende Firma-RLS und Audit bleiben bestehen. Prognose ist ein Szenario, kein Gewinn.

### Jahresplanung (029)
Im Unternehmer-Cockpit: Jahresrohertrag, zusätzliche Ausfallwochen, Produktivität, Zielrate sowie rechnerischer Rest nach Tilgung und Investitionen. Szenario ohne Speicherung; keine Liquiditätsprognose. Test: `node --test tests/jahresplanung.test.js`.

### Offline-Sicherheit (Stand 030)
Fehlgeschlagene Jobs bleiben erhalten; FIFO stoppt bei Fehlern. Ab fünf Fehlern manuell über Jetzt senden erneut versuchen. Speicherlesefehler werden angezeigt. Web Locks verhindern parallele Übertragung in unterstützten Browsern. Kein garantierter Exactly-once-Versand; Browser-Speicher kann weiterhin verloren gehen.

### Monatsvergleich (031)
Im Unternehmer-Cockpit: Jahreswahl, Monatsumsatz, Rohertrag, Arbeitsstunden und Abweichung vom aktuellen Rohertragsziel. Laufende Monate und fehlende EK werden nicht bewertet. Migration 025; Demo nutzt vorhandene Jahres-Musterdaten und Zielwerte. Historische Ziele und Liquidität sind nicht enthalten. SQL-Test test_025.sql.

### Liquiditätsplanung (032)
Unternehmer-Cockpit: zwölf Monatswerte nach Zahlungszeitpunkt, Mindestreserve und zusätzlicher Reservebedarf. Manuelles Szenario ohne Speicherung oder Bankabgleich; keine untermonatliche Prognose. Keine Migration. Test: `node --test tests/liquiditaet.test.js`.

### Materialbedarf im Leitstand (033)
Rechnerische Unterdeckung für erfasste Lagerartikel offener Aufträge; keine Reservierung oder automatische Bestellung. Bereits verbaute Teile und offene Bestellungen werden nicht verrechnet. Offline gilt der letzte gespeicherte Stand.

### 034 – Rentabilität
Nachkalkulation: Kunden/Fahrzeuge nach stabiler ID, Stundenrate nur bei vollständigen Daten und mindestens 120 Minuten. Migration 026 ergänzt die bestehende View; vorhandene historische Demo-Belege werden genutzt. SQL-/Browserprüfung offen.

### Automatische Aufgabenliste (035)
Im Werkstatt-Leitstand werden Prüfhinweise nach Priorität sortiert. Grundlage ist der geladene Stand; keine automatischen Buchungen oder Nachrichten. Fehlende Daten können falsche Hinweise erzeugen.

### Stufe 036 – Kooperationsvorschau
Im Unternehmer-Cockpit: manuelle monatliche Netto-Abstimmung von Pauschale und gegenseitigen Leistungen. Keine Speicherung, Rechnung, Buchung, Umsatzsteuerberechnung oder firmenübergreifende Verbindung.

### PDF-Archiv (037)
Archivierte Rechnungen werden beim Abruf auf SHA-256 geprüft. Bei Archivfehlern keine Ersatzdatei erzeugen; Administrator muss Original und Metadaten prüfen. Festschreibung und Archivierung sind getrennte Schritte. Demo besitzt kein echtes Archiv.

## Stand 038 – Bedienbarkeit
Unternehmermodule als native aufklappbare Bereiche (anfangs geschlossen, Eingaben bleiben beim Einklappen im DOM). Responsive Kennzahlen, Fokusmarkierung, reduzierte Bewegung und größere Suchziele. Keine Änderung der Berechnungen. Visuelle Browserprüfung und Build offen.

### Version 039
Selten genutzte Seiten werden bei Bedarf geladen. Bei Ladefehlern kann die App neu geladen werden; ungespeicherte Eingaben können dabei verloren gehen. Offline sind noch nie geladene Seiten möglicherweise nicht verfügbar. Der Service Worker speichert nur statische App-Ressourcen im eigenen Installationspfad. Vollständige Browser- und Build-Prüfung steht aus.

### Stand 040 – Qualitätssicherung
`npm test` führt die vorhandenen Node-Tests aus. Der GitHub-Actions-Workflow prüft Installation, Tests und beide Builds, sobald das Projekt in einem Repository mit aktivierten Actions liegt. Siehe FREIGABE.md für die offenen Abnahmekriterien. Keine Produktionsfreigabe.

## Erweiterung 041
Preisstrategie und Auslastung im Unternehmer-Cockpit: manuelles Szenario mit Mindest- und Zielstundensatz, Rabatt und Kapazitätsgrenze. Keine Speicherung oder Buchung.

### Investition und Amortisation
Im Unternehmer-Cockpit: zusätzliche monatliche Zahlungsströme, Kapitalbedarf, Restwert und einfache Amortisation. Keine Buchung oder Speicherung.

### Version 043
Tagesrentabilität im Unternehmer-Cockpit auf Basis der Wochenkapazität. Keine Echtzeitmessung, keine neue Migration. Fehlende Kosten sperren Vergleich; zukünftige Tage nur Planung.

### 13-Wochen-Liquidität (044)
Im Unternehmer-Cockpit: Zahlungsströme je Woche manuell planen. Bei Änderung des Startdatums bleiben die Eingaben an ihrer Wochenposition. Keine Speicherung oder Bankanbindung.

### Bestellbedarf (045)
Migration 027 ergänzt offene Aufträge in der bestehenden Bestellvorschlagsansicht. Verbrauch und Auftragsbedarf werden per Maximum kombiniert. Entwürfe zählen weiterhin als offene Bestellungen; Liefertermine und bereits verbaute Teile werden nicht geprüft.

## Version 046
Optionales Lagercontrolling mit ABC nach aktuellem EK, Inaktivitätsfilter und rechnerischer Reichweite. Migration 028 erforderlich. Maximal 1000 Artikel, keine historische Durchschnittsbestandsbewertung. SQL und Browser nicht getestet.

### Terminvorschläge (047)
Im Terminplan (Tagesliste oder Raster) Arbeitsdauer und Puffer eingeben. Vorschläge öffnen die bestehende Auftragserfassung. Vor Buchung Verfügbarkeit prüfen.

## 048 – Fahrzeugcheck
Separater manueller Zustandsbericht im Auftrag mit zehn Prüfpunkten, vier Zuständen, Profiltiefe und Befund. Nur Textentwurf zum Kopieren, keine Speicherung, keine Änderung des Annahmeprotokolls.

## 049 – Rechnungsprüfung
Lesender Bestellabgleich im Wareneingang, gruppiert nach Artikel-ID; gewichtete EK-Preise, Mengenabweichung und exakte Dublettenprüfung je Lieferant. Keine unabhängige Drei-Wege-Prüfung, keine Freigabe, keine Prüfung von Rabatten/Nebenkosten, keine Speicherung. Teil-/Sammellieferungen manuell prüfen.

## Version 050
Manuelles Finanzszenario im Unternehmer-Cockpit: Steuerrücklagen, Mindestreserve, freie Liquidität und Vergleich einer Kreditrate mit monatlicher Zusatztilgung. Keine Speicherung, keine verbindliche Steuerberechnung, keine Bankanbindung.

## 051 – Werkstattassistent
Priorisierte, lesende Tagesbesprechung im Leitstand; Material, Planzeit, Aufgaben und überfällige Posten. Maximal zwölf Hinweise sichtbar. Keine automatische Ausführung, keine Push-Nachrichten. Build und Datenbankintegration nicht geprüft.

## 052 – Dashboard
Neun bestehende Module individuell ein-/ausblenden und verschieben; vier Vorlagen. Speicherung lokal je Benutzer-ID, keine Rechteänderung. Warnungen und Schnellzugriffe bleiben sichtbar. Alle bisherigen Datenabfragen bleiben aktiv. Keine Synchronisierung zwischen Geräten.

### KI-Belegprüfung (053)
Im Wareneingang PDF oder Foto auslesen, Original vergleichen und Positionen einzeln auswählen. Externer KI-Dienst benötigt konfigurierte Secrets und datenschutzrechtliche Prüfung.

### Version 054 – Fahrzeugschein
Explizite Sichtprüfung vor Übernahme, formatgeprüfte FIN/HSN/TSN/PLZ und Kalenderdaten, manuelle Auswahl bei Bestandstreffern. Korrektur neuer Daten im anschließenden Formular. Externer KI-Dienst und Browser nicht getestet; Trefferliste kann unvollständig sein. Keine neue Migration.

### Diktatprüfung (055)
Vor Übernahme müssen Mengen, Preise, Einheiten und Artikelzuordnungen geprüft werden. Nullpreise ausdrücklich bestätigen. Browser-Spracherkennung und externe KI können Daten übertragen.

### Postfach-Abrufbericht (056)
Der Abruf zeigt neue Anhänge, Dubletten, Fehler und abgelehnte Anhänge. Leere oder über 15 MiB große PDF/XML-Anhänge werden nicht übernommen; betroffene Nachrichten werden nicht ausdrücklich als gelesen markiert. Die Suche filtert die maximal 200 geladenen Belege. Keine automatische Buchung.

### Retouren und Altteilpfand (057)
Unter Lager & Einkauf: Rückgaben manuell erfassen, Fristen und erwartete Beträge überwachen, Versand und Gutschriftstatus markieren. Migration 029 erforderlich. Keine automatische Bestands- oder Finanzbuchung.

### Kundenportal: Status (058)
Auftragsfortschritt wird aus dem bestehenden Auftragsstatus angezeigt und etwa alle 30 Sekunden neu geladen. Abholzeit ist unverbindlich.

### 059 – Kundenkommunikation
In der Halle Eingangsbestätigung oder Rücksprache als E-Mail vorbereiten. WhatsApp/SMS öffnen lediglich den externen Client; erst nach tatsächlichem Kontakt separat bestätigen. Demo-E-Mail-Vorschauen gelten nicht als Versand. Keine automatische Zustellung; Live-Tests stehen aus.

## Version 060
Arbeitsplatzübersicht in Halle: laufende Aufträge nach vorhandener Bühnenzuordnung, Konflikte, fehlende Zuordnung und Warteschlange. Keine physische Ortung, keine neue Migration.

Version 061: Nachkalkulation nach Dienstleistung (heuristische Zuordnung), Migration 030.

### Automatisierungseditor
Im Leitstand persönliche Prüfregeln erstellen, aktivieren und entfernen. Regeln bleiben lokal auf dem Gerät; keine automatische Buchung oder Nachricht.

Servicekampagnen: Kundenbindung → Aktion / Rundmail. Empfänger einzeln auswählen und Rechtsgrundlage prüfen.

## Version 064
CSV-Preisvorschau: EK-Änderung, Rohertragsverlust je Einheit und unverbindlicher VK zum Erhalt des absoluten Rohertrags. Keine historische Speicherung oder Lieferantenvergleich. Kein automatischer VK-Vorschlag-Import.

### Bankabgleich (065)
CAMT/CSV importieren, Vorschläge prüfen und Zuordnung bestätigen. Konkurrierende Zahlungen werden nicht gesammelt zugeordnet. Fremdwährungen und Überzahlungen separat klären. Keine direkte Bankanbindung.

### 066 – Fahrzeuggarage
Kundenportal: Fahrzeugkarten, Kilometerstand und HU-Monatsstatus (Berlin). Bestehende tokenbasierte RPC, keine neue Datenfreigabe. Nur lesend; keine Kundenkonten oder Terminbuchung.

## 067 – Digitale Servicehistorie
Migration 031 vor Nutzung einspielen. Nur eigene festgeschriebene, nicht stornierte Fahrzeugrechnungen der letzten drei Jahre (max. 200); keine Hersteller-Serviceheftintegration.

### 068 Portal-Termine
Migration 032 verknüpft neue Portal-Anfragen mit dem tokengeprüften Kunden und aktivem Fahrzeug; bestehende Slot- und Buchungs-RPC werden genutzt. Keine Selbststornierung oder Verschiebung; Altanfragen nicht automatisch zugeordnet. SQL und Browser nicht getestet.

### 069 – Zusatzarbeitsfreigaben
Portal-Historie über Migration 033, letzte 100 Anfragen; bestehende Einzelentscheidung unverändert. Token ist ein Besitznachweis, keine verifizierte Identität. SQL- und Browsertests offen.

### 070 – Kundenportal-Fotos
Migration 034 einspielen. Im Auftragsfoto-Dialog können geeignete JPEG-Fotos nach manueller Datenschutzprüfung einzeln freigegeben oder widerrufen werden. Standardmäßig privat; Tacho- und Annahmebilder ausgeschlossen. Freigabe separat vom unveränderlichen Annahmeprotokoll, mit Audit-Trigger und Bindung an den Kunden zum Freigabezeitpunkt. Portal zeigt höchstens 20 Fotos, keine internen Notizen. Widerruf entfernt keine bereits gespeicherten Kopien. Keine automatische Vorher/Nachher-Paarung. Datenbank- und Browsertests ausstehend.

### Version 071 – Fahrzeugübergabe
Interne Checkliste im Auftragsdetail, einmalige serverseitige Erfassung und lesende Portalhistorie (100 Einträge). Keine Kundenunterschrift, kein PDF, keine Änderung des Auftragsstatus. Migration 035; Datenbank- und Browsertests ausstehend.

## Version 072 – Reifenhotel im Portal
Migration 036 liefert maximal 100 aktuell eingelagerte eigene Radsätze, ohne Lagerplatz oder interne Notizen. Profiltiefen sind historische Messwerte; fehlende Werte bleiben sichtbar. Keine automatische Terminbuchung oder Reifenangebote.

## Version 073 – Portal-Zahlungsübersicht
Migration 037 vor Nutzung anwenden. Separate tokengebundene Lese-RPC für maximal 200 offene, nicht stornierte Rechnungen, inklusive historischer Bankverbindung. Betrag wird beim Öffnen neu abgefragt; IBAN-Prüfsumme, GiroCode und Kopierfunktion. Keine Zahlungsbuchung, kein PSP, keine Zahlungslinks. Zwischenzeitliche Zahlungen bleiben möglich. 150 JavaScript-Tests bestanden; Build wegen fehlendem Vite nicht möglich; SQL und Browser ungetestet.

### 074 – Kundenbonus
Unter Kunden binden → Bonus kann die Werkstatt nach dokumentierter Zustimmung die Teilnahme aktivieren, Punkte mit Begründung vergeben oder abziehen und die letzten 100 Buchungen einsehen. Das Portal zeigt nur den eigenen aktiven Punktestand. Migration 038 sperrt direkte Tabellenzugriffe und serialisiert Buchungen je Kunde; Korrekturen erfolgen durch Gegenbuchungen. Keine automatische Rabatt- oder Rechnungsbuchung, keine Geldguthaben, keine automatische Punktevergabe, keine rechtlich geprüften Teilnahmebedingungen. Kundenauswahl auf 500 aktive Kunden begrenzt. SQL/RLS und Browser vor Produktivbetrieb testen.

### Version 075
Migration 039 nach 038 ausführen. Portal-Rechnungsdaten werden auf die PDF-Felder begrenzt, inaktive Kunden können keine Rechnungen abrufen oder Erinnerungseinstellungen ändern. Im Kundenstamm kann der Portal-Link widerrufen werden. Bei erneuter Link-Erstellung entsteht ein neuer Token. Siehe AUDIT.md für offene Sicherheitsprüfungen. Keine Produktionsfreigabe.

### Version 076 – Business Intelligence
Im Unternehmer-Cockpit: Jahresvergleich abgeschlossener Monate mit identischem Vorjahreszeitraum, Nettoumsatz, Rohertrag, Marge, Stunden, Abrechnungsquote und Zielerreichung. Bestehende RPC cockpit_monate, keine Migration. Aktuelles Ziel statt historischer Ziele; kein Gewinn. Lagerpaket zurückgestellt.

### Version 077
Monatliche Umsatzanalyse im Unternehmerbereich, Migration 040. Festgeschriebene Belege inkl. Stornos, aktuelle Artikelklassifikation, manuelle nicht gespeicherte Kosten. Fehlende EK bei Nicht-Arbeitspositionen blockieren Ergebnis. Keine steuerliche Gewinnermittlung. Lagerpaket zurückgestellt.

## Version 078 – Produktivitätsanalyse
Monatliche interne Analyse auf Basis bestehender RPCs cockpit_monate und bi_umsatz_monat. Anwesenheit manuell, nicht gespeichert; Auftragszeit ist keine nachgewiesene produktive Zeit. Potenzial = nicht erfasste Anwesenheitszeit × Szenario-Stundensatz, kein Umsatznachweis. Negative Verkaufswerte werden nicht ausgewertet. Keine Migration.

## 079 Kundenwertanalyse
Jahresranking im Unternehmer-Cockpit, Rechnungskunden, Auftragswiederkehr, Inaktivität ab 180 Tagen. Keine Abwanderungsprognose. Bestehende View; bei 1000 Zeilen keine Auswertung, Ranking maximal 50. Fehlende EK unterdrücken Rohertrag.

### Version 080
Leistungsrentabilität im Unternehmerbereich: Jahresvergleich nach heuristischer Leistungsgruppe, deduplizierte Auftragszeiten, Stundenrate nur für Gruppen mit bekannten EK und Zeit. Keine Migration. Abfragegrenze 1000; keine Auswertung bei Erreichen. Zeiträume können verzerren.

### Dynamische Jahresprognose (081)
Im Unternehmer-Cockpit: Ist-Werte abgeschlossener Monate und drei veränderbare Restjahresfaktoren. Monatliche Gesamtkosten ohne Material manuell ergänzen. Keine Saisonautomatik, keine Speicherung.

## Version 082 – Break-even
Monatliches Monitoring über bi_umsatz_monat; manuelle Kosten, Unternehmerlohn, Stundensatz und Restarbeitstage. Keine historische Tageskurve, keine Liquiditätsrechnung, keine Speicherung der Eingaben.

### Version 083 – Monatsbericht
Monatsbericht im Unternehmer-Cockpit, standardmäßig letzter abgeschlossener Monat. Vormonatsvergleich inklusive Jahreswechsel, aktuelle Planwerte, regelbasierte Hinweise und Kopierfunktion. Keine Archivierung oder automatische Zustellung. 180 JavaScript-Tests bestanden; Build blockiert (vite fehlt), Browser/SQL nicht getestet.

### Version 084
Regelbasierter Unternehmensberater im Unternehmer-Cockpit; abgeschlossene Monate, aktuelle Plankosten, priorisierte Hinweise. Schwellen: Abrechnungsquote unter 90%, Umsatzrückgang ab 10%. Potenziale nicht addieren; keine externe KI, keine automatische Preisänderung. Keine Migration.

### BI-Datenqualität (085)
Im Unternehmer-Cockpit Monat auswählen und beide Monats-RPCs abgleichen. Sechs Kontrollen prüfen Eindeutigkeit, Positionssummen, Umsatz, EK-Vollständigkeit, Rohertrag und Zeitdaten. Kein steuerlicher Gewinnnachweis; aktuelle Plankosten sind keine historischen Ist-Kosten. Rechnungsdatum und Arbeitsdatum können abweichen. Abweichende EK-Definitionen und parallele Buchungen können Warnungen auslösen. Keine automatische Korrektur.

## 086 Technische Fahrzeugakte
Migration 041: separate append-only technische Angaben mit Pflichtquelle, authentifizierter RPC und Audit-Trigger. Kundenakte zeigt letzte 100 Einträge. Keine Herstellerdaten oder automatische Quellenverifikation.

## Version 087
Wartungsziele aus manuell dokumentierten Monats-/km-Intervallen, Migration 042, Kundenakte. Letzte 100 Ziele, neuester Eintrag je Arbeitsbezeichnung; keine automatische Herstellerdatenprüfung oder Erinnerungen. Historie enthält Ziele, keine Nachweise ausgeführter Arbeiten.

## Version 088
Betriebsstoffe je Fahrzeug: Art, Bauteil/Befüllverfahren, Norm/Freigabe, optionale Menge und Einheit, Pflichtquelle. Migration 043, append-only RPC und Audit. Letzte 100 Einträge; keine Herstellerdaten oder automatische Freigabeprüfung.

### Technisches Archiv (089–095, Basis)
In der Kundenakte: sechs Fachbereiche mit manueller Quellenangabe, Historie und Suchfilter. Migration 044. Details und offene Aufgaben in ENTWICKLUNG.md.

### Smart Office (Teilumfang 096–105)
Im Posteingang befindet sich eine zusätzliche Arbeitsliste mit Klassifizierungsvorschlägen, Prüfsummen-Dublettenhinweisen, manuellen Belegabgleichen, Freigaben, Fristen, Vertragsnotizen, wiederkehrenden Ausgaben und CSV-Export. Migration 045 erforderlich. Freigaben lösen keine Zahlung aus. Details und Grenzen siehe ENTWICKLUNG.md.

### Workflow-Cockpit (115 Teilumfang)
Im Leitstand: lesende Prüfhinweise für Vorbereitung, Material, Termine, Abholung, Zahlungen, HU/Wartung und Nachlauf. Keine automatischen Schreib- oder Versandaktionen. Siehe ENTWICKLUNG.md.

## Assistenz Pro (125 Basis)
Lokale regelbasierte Hilfen im Leitstand und Unternehmer-Cockpit; keine generative KI. Details und offene Punkte in ENTWICKLUNG.md.

### Finance Pro (135 Basis)
Im Unternehmer-Cockpit: fünf manuelle Szenariorechner für Liquidität, Fixkosten und Stundensatz, Finanzierung, Unternehmenswert und Vermögensentwicklung. Keine Speicherung, keine automatische Buchung, keine Steuer- oder Anlageberatung. Vorhandene Steuerplanung bleibt separat.

### CRM Pro (145 Basis)
Im Unternehmer-Cockpit: interne Kundensegmente, Servicepreis-, Kampagnen- und Abo-Szenarien. Keine automatische Werbung, keine Buchungen. Siehe ENTWICKLUNG.md.

## Performance Pro
Im Leitstand: Prüfreihenfolge, Soll-Ist-Abweichungen und manuelle Kapazitäts-, Nacharbeits- und Werkzeugszenarien. Keine Live-Telemetrie, keine Speicherung.

### Standortkoordination (165 Basis)
Im Unternehmerbereich unter Kooperation: temporäre Standorttermine, Konfliktprüfung gleicher Ressourcen am selben Tag, manuell prüfbarer JSON-Entwurf und Kostenaufteilung. Keine gemeinsame Datenbank, keine Übertragung, keine Buchung. Nur neutrale Ressourcenkennungen eingeben.

### Mobil-Cockpit (175 Basis)
Unter Mehr → Mobil-Cockpit: Schnellaktionen, interne Fahrzeugcodes scannen und kommende Termine einzeln als ICS exportieren. Fahrzeug-QR in Kundenakte erzeugen. Codes nicht öffentlich verteilen. ICS enthält Terminzeit und interne Auftrags-UUID, keine Kundennamen; manuell importieren, Änderungen nicht synchronisiert. Manifest-Shortcuts nur bei Browserunterstützung.

### Produktionsvorbereitung 185
Nach `npm ci` auf einem Rechner mit Registry-Zugang `node scripts/release-check.mjs` ausführen. Siehe FREIGABE.md und RESTORE.md. Keine Produktionsfreigabe; Einrichtungskontrolle prüft nur Vollständigkeit gespeicherter Firmendaten.

## Kommunikation (195 Basis)
Migration 046 erweitert Office-Vorgangsarten; Rückrufe benötigen eine Frist. Interne manuelle Erfassung, keine externen Dienste. Siehe ENTWICKLUNG.md.

### Smart Pricing Pro (205 Basis)
Im Unternehmer-Cockpit: manuelle Preis-, Rabatt-, Mengen- und Angebotskalkulation. Keine automatische Preisänderung; Fixkosten separat berücksichtigen.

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

### Prüfstand 416 (4.12.2026)
Verifiziert: Migrationen 001–049 auf PostgreSQL 16 (zweimal), SQL-Tests grün, 390/390 Node-Tests, Build, Demo-Start und -Neustart, 10 Browser-Testreihen.
Repariert/ergänzt:
- **Demo startete nicht:** 015, 016 und 026 brachen beim Wiedereinspielen an erweiterten Views ab (`v_nachkalkulation`, `v_bestellvorschlag`). Ältere Definition wird übersprungen, wenn die View schon breiter ist.
- **Kooperation:** echte Monatsabrechnung wiederhergestellt; Gegenrechnungs-Vorschau und Standortplanung aufklappbar darunter.
- **Start-Knopf** oben auf jeder Seite (Handy → Halle, PC → Übersicht), Logo führt zur Übersicht.
- **Lieferschein → Auftrag (Migration 049):** Wareneingangs-Positionen auf einen oder mehrere offene Aufträge verteilen.
