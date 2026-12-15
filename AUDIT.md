# Audit – erster Korrekturstand, 03.12.2026

Nicht produktionsfreigegeben. Originalarchiv unverändert. Statische Teilprüfung, kein vollständiger Sicherheits- oder GoBD-Nachweis.

## Behoben (Quellcode)
- P0: PostgreSQL-Funktionen haben standardmäßig PUBLIC EXECUTE. 001 enthält SECURITY DEFINER für naechste_nummer; 017 entzieht anonyme Ausführung interner Funktionen und View-Zugriff. Öffentliche RPCs bleiben explizit erlaubt. Annahme: public enthält nur App-Funktionen; andere Integrationen vor Einsatz prüfen.
- P1: format.js meldete beim abgelehnten Ersatzdownload Erfolg. Regressionstest bestanden.
- P1: CSS hatte 30/32 px kleine Buttons; mobile Mindesthöhe 44 px, Eingabeschrift 16 px, flexiblere Kacheln. Visuelle Prüfung ausstehend.

## Offen / vor Produktivbetrieb
- P0: naechste_nummer bleibt für authenticated direkt aufrufbar (auch für Spaltendefaults nötig). Nummernkreis kann dadurch Lücken erhalten. Separaten abgesicherten Nummernvergabeweg entwerfen und testen.
- P0: 001 rechnung_hash_berechnen deckt nicht alle Rechnungsfelder ab (z.B. fahrzeug_snapshot, zahlungsziel). concat_ws überspringt NULL und nutzt unmaskierte Trennzeichen. Versionierte Hash-Erweiterung erforderlich; bestehende Hashes nicht neu schreiben. pruefe_hashkette prüft keine fehlende erste Nummer oder abgeschnittenes Kettenende gegen externen Anker.
- P0: 001 rechnungsposition_schutz liest Status ohne Eltern-Zeilensperre; Konkurrenz mit Festschreibung testen. Festschreibung nutzt ein transaktionslokales GUC als Freigabe; gegen direkte SQL-Aufrufe absichern.
- P0: 014 assistent_sql nutzt dynamisches SQL mit Präfixprüfung und transaction_read_only; tatsächliche Wirksamkeit unter PostgREST prüfen. Kein Nachweis einer sicheren Nur-Lese-Sandbox.
- P0: 016 termin_buchen prüft Kapazität und Limits vor INSERT ohne sichtbare Serialisierung. Parallelbuchungen testen und atomar absichern. Rate-Limits für weitere öffentliche RPCs prüfen.
- P1: format.js lokalInput/ausLokal verwenden Gerätezeitzone statt Europe/Berlin; DST-Strategie und alle Aufrufer prüfen.
- P1: ReifenAngebote.jsx nutzt window.open entgegen Projektregel.
- P1: 002 Storage-Migration und 001 Basisschema sind nicht vollständig wiederholbar; Demo nutzt 001 nur beim Neuaufbau. Alte Migrationen nicht ändern; Installationsstrategie klären.
- P1: Lagerbestand, Aufbewahrung, Backup-Wiederherstellung, Offline-Konflikte und vollständige Stammdaten-Audits noch nicht verifiziert.
- P2: Funktionsprüfung und Performance-Messung im Browser ausstehend. Bestehende Module nicht duplizieren.

## Prüfstatus
Node-Regressionstest: 1/1 bestanden. SQL-Testdatei erstellt, nicht ausgeführt. npm ci offline scheitert an fehlendem Paketcache; Online-Installation nicht verfügbar. Kein PostgreSQL-Client vorhanden. Vite-/Demo-Build, Playwright, 390-px-Ansicht, Dunkelmodus, Hash-Kette und Lagerbestand nicht geprüft. Keine neuen fachlichen Tabellen oder Musterdaten erforderlich für diese Korrekturen.

## Stufe 018 – Quellcode-Korrektur
- Interne Nummernvergabe für Rechnungen; direkte Aufrufe über naechste_nummer('rechnung') abgewiesen. Überlange Nummern werden nicht mehr durch lpad abgeschnitten.
- Hash v2 mit strukturiertem JSON, vollständigem Rechnungssnapshot und Positionen, UTC-Zeitdarstellung; v1 unverändert weiter prüfbar. PDF-Pfad und PDF-Hash ausgenommen wegen bestehender nachträglicher Archivierung.
- Positions-Trigger sperrt Elternzeilen in fester Reihenfolge. Festschreibungs-Trigger prüft zusätzlich den Eigentümer der Festschreibungsfunktion. Erste fehlende Kettennummer wird erkannt.
- SQL-Test mit rückrollbaren Ölwechsel-Testdaten ergänzt. Kein UI-Umbau nötig. Bestehende Demo-Musterdaten bleiben erhalten.
- Offen: externe Kettenanker, PDF-Archivintegrität, bereits bestehende Nummernlücken, SQL-Assistent, parallele Transaktionstests, Steuerberechnung (bestehende Rundung je Steuersatz statt je Position), Storno bei geänderten Firmendaten/Steuerstatus. SECURITY-DEFINER-Eigentümer und Schema-Rechte müssen in echter Supabase-Instanz geprüft werden.

## 019 – Teilstand Betriebssicherheit
- Öffentliche Buchungs-RPC und Übernahme teilen eine Zeilensperre; direkte Planänderungen sind noch nicht abgedeckt.
- Lagertrigger prüft Abgänge unter Artikel-Zeilensperre; Parallelität und Demo-Historie nicht verifiziert.
- E-Mail-Rate-Limit ergänzt; keine neue öffentliche RPC.
- Zeit-Helfer getestet unter America/New_York und Asia/Tokyo (je 3 Tests grün).
- Vite fehlt; Demo-Build nicht abgeschlossen. Kein PostgreSQL verfügbar. SQL-Test erstellt, nicht ausgeführt.
- Keine Produktionsfreigabe. Bestehende Migrationen unverändert. Keine neuen UI-Seiten oder Musterdaten; vorhandene Abläufe werden gehärtet.

## Stand 020
Mobile Schnellzugriffe und Tagesagenda ergänzt, Kalenderberechnung auf Berliner Kalendertage umgestellt. Bestehende Daten und Migrationen unverändert. Node-Tests in Los Angeles (5/5) und Tokio (2/2 Kalender) bestanden, JSX-Syntaxprüfung per TypeScript-Transpiler bestanden. Vite fehlt; Demo-Build abgebrochen, keine Browser-/Playwright-/PostgreSQL-Prüfung. Offene Sicherheitsarbeiten aus 019 (manuelle Terminüberschneidungen, Offline, KI-SQL, Storno/USt) bleiben offen. Keine Produktionsfreigabe.

## 021 Tagescockpit
Migration 020 (nächste freie SQL-Nummer) ergänzt optionale Ziele und lesende Tagesaggregation. Bestehende Belege bleiben unverändert. Keine automatische Gewinn- oder Auslastungsberechnung; fehlende EK können Rohertrag verzerren. Aktionstagscontrolling und offene Sicherheitsarbeiten bleiben offen. SQL- und Browserprüfung ausstehend.

## 022 – Sicherheitskorrektur, keine Freigabe
Migration 021 ersetzt frei formuliertes SQL durch sechs feste Abfragen mit gebundenen Parametern; alte RPC gesperrt. Neue App nutzt keinen externen KI-Dienst, alte Edge Function muss neu deployt werden. Bewusste Funktionseinschränkung bis zu sicherer KI-Architektur. SQL-Test erstellt, nicht ausgeführt. Node-Regressionen 7/7 bestanden. npm ci offline ENOTCACHED (yargs-parser); PostgreSQL nicht verfügbar. Vite, Demo, Browser, Hash-Kette, Lager und alle übrigen offenen Punkte nicht freigegeben. Keine neuen fachlichen Tabellen oder Musterdaten erforderlich.

## 023 – Aktionstagsplanung
Bestehende Aktionstage um lokale Szenariokalkulation ergänzt. Keine Migration, keine neuen Rechte oder persistenten Daten. Bestehende Demo-Buchungen dienen als Ausgangspunkt; Kosten bleiben offen. Kapazität konservativ nach längerer Dauer aus Takt/Bearbeitung; parallele Plätze setzen genügend Personal voraus. Keine Ist-Auswertung, keine gespeicherten Szenarien, keine Preisstaffel oder Pausenplanung. 12 Node-Tests bestanden. Vite-Aufruf ohne installierte Abhängigkeiten nach Zeitlimit abgebrochen; Browser und Datenbank weiterhin ungeprüft. Offline-Konflikte, Storno/USt und übrige Freigabepunkte bleiben offen.

## 024
Planwerte pro Aktionstag, Audit und lesender Soll-Ist-RPC. Bestehende RLS der Aktionstage bleibt maßgeblich. 12 vorhandene JS-Tests grün; SQL, Build und E2E nicht nachgewiesen. Preisstaffeln, mehrere Szenarien je Tag, Durchlauf und Offline offen.

## 025
Lokaler Ölpreisrechner mit Beispielwerten, drei Grundpreisvarianten und Übernahme in vorhandene Planung. Keine neue Datenbankfunktion. Preisstaffeldetails nicht persistent. Browser, Build und bisherige SQL-Freigabepunkte offen.

## Stand 027
Wochenkapazität, Migration 023, Firma-Arbeitszeitfelder, Demo-Seed und SQL-Test ergänzt. 22 JS-Tests bestanden. Vite fehlt, Demo-Build abgebrochen, kein PostgreSQL/Browser-Test. Keine Produktionsfreigabe. Historische Kapazität basiert auf aktuellen Vorgaben; keine Ist-Anwesenheitsmessung oder personenbezogene Produktivität.

## 028
Unternehmerplanung ergänzt. SQL- und Browserprüfung ausstehend; keine Produktionsfreigabe.

029: Jahresplanung als lokales Szenario, keine Datenbankänderung. Build und Browserprüfung ausstehend.

## Stand 030
Offline-Warteschlange: kein automatisches Löschen nach fünf Fehlern, FIFO-Stopp, manuelle Wiederholung, Speicherfehleranzeige, Web Locks soweit unterstützt. Vier Node-Regressionstests. Browser/IndexedDB-Integration und serverseitige Idempotenz offen.

## 031 – Monatsvergleich
Migration 025 und UI ergänzt. Bestehende Tagesaggregation wiederverwendet; Laufzeit bei großen Datenbeständen noch zu messen. SQL- und Browserprüfung offen.

## 032 Liquidität
Manuelles Szenario ohne Datenbankänderung. Build und Browserprüfung ausstehend.

- 033: Materialbedarfsanzeige im Leitstand; zwei Unit-Tests, keine SQL-Änderung. Browserintegration und Build offen.

## 034
Kunden-/Fahrzeugrangliste, unvollständige Gruppen ausgeschlossen. Bestehende View-Stornologik unverändert; Datenlimit und fehlende EK-Erkennung bleiben Einschränkungen.

## 035 – Automatische Aufgabenliste
Lesende Hinweise im Leitstand zu offenen Freigaben, Terminen, Rechnungen, Abholung, Benachrichtigung und Arbeitszeit. Keine automatische Aktion. Begrenzte Abfragen und Offline-Daten können Hinweise verfälschen; Browser- und Demo-Integration ungeprüft.

## Stufe 036
Kooperationsvorschau mit centgenauer Berechnung und drei Unit-Tests. Keine Migration. Keine persistente Abrechnung, Auftragsweitergabe oder rechtliche Aufrechnung. Build und Browserprüfung offen.

## 037 – PDF-Archivintegrität
Original-PDF beim Abruf gegen SHA-256 prüfen; fehlende oder beschädigte Originale nicht regenerieren. Archivierungsfehler nicht verschweigen (Festschreibung bleibt bestehen). Demo ohne Storage bleibt ausdrücklich ausgenommen. Hash-Prüfung ohne Ergebnis nicht als Erfolg darstellen. Offene Risiken: Upload und Metadatenbuchung sind nicht atomar; verwaiste Dateien benötigen kontrollierte Wiederherstellung. Keine externe Kettenverankerung, keine vollständige GoBD-Prüfung. SQL-, Build- und Browserprüfungen offen.

## 038 – UI
CSS und Unternehmer.jsx angepasst; keine Migration. Keine visuelle Abnahme, kein Accessibility-Audit.

## 039 – Performance und PWA-Stabilität
- 20 Seitenimporte auf React.lazy umgestellt; Suspense und pfadbezogene Fehlergrenze ergänzt. Tatsächliche Chunk-Größe nicht gemessen; statische Querimporte können Aufteilung verhindern.
- Service Worker auf statische Pfade begrenzt, keine autorisierten oder Query-Requests, keine fehlerhaften/privaten Netzwerkantworten speichern; Cache-Namensraum pro Installationspfad. Alter globaler Cache bleibt bewusst unangetastet. Kein erzwungenes skipWaiting.
- Noch nie geladene Module sind offline möglicherweise nicht verfügbar. Kein vollständiger Offline-Precache. Build und Browserprüfung offen.
- 53 Node-Tests bestanden, davon zwei neue SW-Tests mit simulierten Browser-APIs. Keine Produktionsfreigabe.

## Stand 040 – Freigabeprüfung
53 Node-Tests bestanden. Offline-Abhängigkeitsinstallation scheitert (ENOTCACHED). Kein Build, SQL- oder Browsernachweis. CI-Workflow und FREIGABE.md ergänzt; CI nicht ausgeführt. Keine Produktionsfreigabe.

## 041
Preisstrategie als reine Szenariorechnung ergänzt. Keine Migration. Build und Browserprüfung weiterhin offen.

## 042 – Investitionsrechnung
Manuelles Investitionsszenario mit Rückfluss, Amortisation und Gesamtrendite. Keine Speicherung, Finanzierung oder Abzinsung. 59 Node-Tests bestanden; Build und Browserprüfung offen.

## 043 – Tagesrentabilität
Drei Unit-Tests für Ziel, fehlende Kosten und Zukunft/Nullstunden. Bestehende Aggregation und deren Grenzen bleiben unverändert. Build und Browserprüfung offen.

## 044 – 13-Wochen-Liquidität
Manuelles Szenario ab frei wählbarem Datum, Wochenendbestände, Reservebedarf und erster Engpass. Keine Speicherung, automatische Verschiebung oder Bankanbindung. Build und Browserprüfung offen.

## 045 – Bestellbedarf
Migration 027 und Demo-Migrationsliste ergänzt; Bestellansicht zeigt Auftragsbedarf. Bestehende Bestellschwellen für reine Verbrauchsprognosen bleiben erhalten. SQL-, Demo-, Build- und Browserprüfung offen.

## 046
Lagercontrolling: Migration 028, drei Unit-Tests; SQL/Build/Browser offen. Verkaufsmenge ohne Stornoabzug, aktive positive Bestände, keine automatische Buchung.

## 047 – Terminvorschläge
Tagesbezogene freie Bühnenzeiten mit Dauer und Puffer, maximal zwölf Vorschläge. Keine verbindliche Reservierung; laufende/über Mitternacht reichende Termine aus Vortagen und Abfragelimits können die Vorschläge verfälschen. Keine Personalplanung.

## 048 – Fahrzeugcheck
Drei Unit-Tests; keine Speicherung oder PDF-Integration. Build und Browserprüfung offen.

## 049
Bestellabgleich und Dublettenhinweis; keine Migration. SQL/API-Integration, Build und Browser nicht geprüft.

## 050
Finanzplanung als reine Berechnung ohne Datenbankänderung; drei neue Unit-Tests. Kein Build- oder Browsertest.

## 051
Regelbasierte Zusammenführung vorhandener Hinweise; drei neue Unit-Tests. Keine Migration. Abfragelimits und Offline-Datenstand beachten.

## 052
Dashboard-Layout lokal je Benutzer-ID; drei neue Unit-Tests. Keine Migration. Browser- und Buildprüfung ausstehend.

## 053 – KI-Belegprüfung
Bestehende KI-Auslesung gehärtet: explizite Positionsauswahl, Pflichtprüfung von Menge und Preis, Nullpreise erhalten, Dateityp und Größe begrenzt. Keine automatische Buchung. KI-Endpunkt und Browser nicht getestet; Übernahme weiterhin nicht atomar.

## 054
93 JavaScript-Tests bestanden (3 neue Fahrzeugschein-Tests). Keine Live-OCR-, Build- oder Browserprüfung.

## 055 – Diktatprüfung
Explizite Artikel- und Nullpreisfreigabe, strikte Mengen-/Preisprüfung; keine automatische Ersatzmenge. Drei neue Unit-Tests. Browser, KI und Datenbankintegration nicht getestet.

## 056 – Postfach
Abrufbericht, lokale Suche, isolierte Nachrichtenfehler und 15-MiB-Anhangslimit. Keine neue Migration. IMAP-Livebetrieb, Build und Browser nicht geprüft.

## Version 057
Retouren und Altteilpfand: Migration 029, operative Statusverfolgung mit Audit-Trigger, keine Buchung. PostgreSQL/PGlite und Browser noch zu prüfen.

## 058 – Kunden-Livestatus
Bestehendes Tokenportal: Statusstufen, erneuter Abruf 30 Sekunden nach Abschluss, manuelle Aktualisierung, Fehleranzeige und Berliner Abholzeit. Keine neue RPC oder Migration. Kein Push; bestehende Token-Sicherheit nicht erneut integrationstechnisch geprüft.

## Stufe 059 – Kundenkommunikation
- Eingangs- und Rückspracheentwürfe in der Halle, manuell editierbar. Keine automatische Zustellung.
- WhatsApp/SMS-Linköffnung in Halle und WhatsApp in Kundenbindung zählt nicht mehr als Versand; separate Bestätigung. Demo-Mailvorschau löst keinen onSent-Callback aus. Gemeinsame E-Mail-Validierung im NachrichtModal.
- 108/108 Node-Tests bestanden. Vite fehlt; Browser, Maildienst und Datenbank nicht getestet. Keine Migration. Versandprotokoll ist kein Zustellnachweis; externe Kanäle und Datenschutz vor Einsatz prüfen. Keine automatische Versandwarteschlange oder Dublettensperre.

## 060 Hallenmanager
Lesende Übersicht vorhandener Arbeitsplätze und Aufträge. Keine physische Belegungsgarantie, maximal 200 Aufträge. Browser und Produktionsbuild offen.

## 061 – Dienstleistungsrentabilität
Heuristische Gruppierung nach aktuellem Kundenwunsch, keine Aufteilung gemischter Aufträge. Migration 030; keine historische Klassifikation. Fehlende Kosten und doppelte Auftragszeiten verhindern Stundenranking. SQL und Browser nicht getestet.

## 062 – Persönliche Prüfregeln
Sechs feste Auslöser, konfigurierbare Schwelle, lokale Speicherung je Benutzer, Auswertung im Leitstand. Keine Hintergrundausführung oder externen Aktionen. Abfragelimits und Offline-Daten können Ergebnisse verfälschen.

## 063 – Servicekampagnen
Drei Vorlagen, explizite Empfängerauswahl, E-Mail-Deduplizierung und manuelle Werberechtsprüfung. Kein Hintergrundversand; keine serverseitige Einwilligungsprüfung.

## 064
Preisimport um Margenanalyse und negative Preisvalidierung erweitert. Node-Tests siehe Testlauf; Produktionsbuild und Browser nicht geprüft. Import bleibt nicht atomar.

## 065 – Bankabgleich
Rechnungsnummern mit Wortgrenzen, Präfix-Fallback nicht sicher, Fremdwährungen von Vorschlägen und UI-Zuordnung ausgeschlossen. Konkurrierende Vorschläge blockieren Sammelzuordnung; Einzelzuordnung mit Bestätigung und Überzahlungsschutz. Sammelzuordnung lädt auch bei Fehler neu. 126 Node-Tests bestanden. Keine Migration; serverseitige Währungsprüfung und atomare Sammelbuchung offen. Vite fehlt, Browser und PostgreSQL nicht getestet.

### 066
Fahrzeuggarage erweitert bestehende portal_lesen-Daten; keine Migration. HU-Monatslogik und fehlende Werte getestet. Token-Isolation nicht live getestet.

## 067
Neue tokengebundene RPC mit expliziter Feldauswahl, aktive Kunden, Rechnungsbezug und Stornoausschluss. SQL-Zugriffstrennung und Browser nicht live geprüft.

068: Portal-Termine, Migration 032, drei JS-Tests; SQL/Browser offen, Build ohne Vite blockiert.

070: 141 JavaScript-Tests bestanden (3 neue Foto-Helfertests). Migration 034 und Demo-Registrierung ergänzt; SQL/RLS nicht praktisch getestet. Build blockiert: vite not found. Keine Produktionsfreigabe.

Version 071: Übergabeprotokoll separat, RPC mit Statusprüfung und Sperre, Portal ohne Empfängername. Keine Korrekturfunktion; SQL und Zugriffstrennung noch nicht praktisch geprüft.

## 072
Portal-Reifenhotel: Migration 036, drei neue Unit-Tests. SQL/RLS und Browser nicht praktisch geprüft; Build mangels Vite nicht möglich.

## 073
Portal-Zahlungsdaten minimiert; aktive Kunden, Stornoausschluss, Restbetrag neu laden. Keine Zahlungsbestätigung. 150 JS-Tests bestanden; SQL/Browser offen, Build: vite not found. Bestehende Portal-RPCs nicht umfassend auditiert.

### 074 Kundenbonus
153/153 Node-Tests bestanden (3 neue Eingabetests). Migration 038 und Demo-Import ergänzt; SQL/RLS nicht ausgeführt. Produktionsbuild blockiert: vite not found. Keine Browserprüfung. Manuelle Zustimmung und Punktebuchung, kein automatischer Rabatt; Wiederholungsbuchungen sind nicht idempotent, vor Produktivbetrieb prüfen.

### 075 – Portal-Sicherheitsprüfung (Teilprüfung)
Legacy portal_rechnung gab vollständige Positionsdaten (EK) und Snapshots (u.a. Portal-Token, interne Firmenparameter) aus. Migration 039 begrenzt die Ausgabe auf PDF-Felder und prüft aktive Kunden; Erinnerungsänderung ebenfalls nur aktiv und nicht NULL. Portal-Link kann explizit widerrufen werden; Referrer-Meta ergänzt. Historische Rechnungen bleiben unverändert. 156 JS-Tests bestanden, davon drei statische Quelltextprüfungen, keine SQL-Ausführung. Build: vite fehlt. Offen: Bonus-Idempotenz, Token-Ablauf, Rate-Limits, vollständige RPC-/RLS-Integrationstests, Browser/PDF-Regression und bereits abgeflossene Daten; vor Produktion prüfen und ggf. Tokens rotieren. Automatische Link-Erzeugung in anderen Workflows kann nach Widerruf einen neuen Link anlegen. Keine Sicherheitsfreigabe.

## 076
BI-Jahresvergleich ergänzt. Drei neue JS-Tests; 159 Tests insgesamt bestanden. Build blockiert (vite fehlt); Browser und Datenbankintegration nicht geprüft.

## 077
Umsatzanalyse: neue interne RPC bi_umsatz_monat, SECURITY INVOKER, anon/public entzogen. SQL und Browser nicht integriert getestet. Kosten manuell, keine historische Kategoriegarantie.

## 078
Produktivitätsanalyse: drei neue Rechentests; 165 Tests bestanden. Produktionsbuild nicht möglich (Vite fehlt). Browser/RPC-Integration nicht getestet.

## 079 Kundenwertanalyse
Drei Unit-Tests; bestehende Nachkalkulationsview, keine Migration. Browser/DB nicht geprüft; Abfragegrenze 1000, keine Vollhistorie.

### 080
Leistungswert: drei Unit-Tests; keine SQL-/Browserintegration. Bestehende Nachkalkulation und deren EK-Erkennung übernommen.

## 081 Jahresprognose
Drei Szenarien aus abgeschlossenen Monaten; manuelle Jahreskosten, keine Saisonautomatik. Keine Migration. Browser/DB nicht getestet; Build mangels Vite blockiert.

## 082
Break-even-Modul mit drei Unit-Tests; keine neue Migration. SQL- und Browserintegration nicht geprüft.

## 083
Monatsbericht auf cockpit_monate, keine neue Migration. Fehlende EK sperren Rohertrag, doppelte Monatszeilen werden abgelehnt. Aktuelle Plankosten statt historischer Ist-Kosten. 180 Tests bestanden; Vite fehlt.

Version 084: Regelbasierter Berater; 183 JavaScript-Tests bestanden. Build blockiert: Vite fehlt. Browser/DB nicht geprüft.

## 085 BI-Datenqualität
Monatlicher Abgleich von cockpit_monate und bi_umsatz_monat: sechs Kontrollen, keine Belegänderungen. Abweichungen können durch unterschiedliche EK-Definitionen oder parallele Buchungen entstehen. BI-Zeitraum lehnt ungültige EK-Zähler und Leerwerte ab. Keine Migration. 186 Unit-Tests bestanden; Build blockiert (Vite fehlt), keine Browser-/DB-Integration.

## 086
189 JavaScript-Tests bestanden. Migration 041 und Browser nicht integrationstgetestet; Build mangels Vite blockiert.

## 087
192 JavaScript-Tests bestanden. Build blockiert: vite not found. Migration und Browser nicht getestet. Warnschwellen 30 Tage/1000 km; Kilometerstand kann veraltet sein. Nur errechnete Ziele und Quelle gespeichert.

## 088
195 JavaScript-Tests bestanden. Migration 043 und UI nicht integriert getestet; Build blockiert (vite fehlt). Quellen manuell, keine verifizierten Füllmengen.

## Autonomer Durchlauf 089–095 (Basis)
Siehe ENTWICKLUNG.md. Migration 044 und technisches Archiv, 203 Node-Tests; Build und DB-Integration offen.

Durchlauf 02: Migration 045 und Smart Office Arbeitsliste ergänzt. 210 Node-Tests bestanden; Vite fehlt, keine SQL-/Browserprüfung. Keine Produktionsfreigabe. Siehe ENTWICKLUNG.md.

## Durchlauf 03
210 Basistests und 217 Tests nach Änderung bestanden. Build fehlgeschlagen (vite fehlt). Keine SQL-Änderung; Browserintegration ungeprüft.

## Durchlauf 04
225/225 Node-Tests bestanden, Build: vite nicht gefunden. Keine SQL-Änderung, Browserintegration ungeprüft.

### 135 Basis
FinancePro.jsx und financepro.js ergänzt, Unternehmer-Cockpit erweitert. 234 Node-Tests bestanden (9 neu); Produktionsbuild wegen fehlendem Vite nicht möglich. Keine SQL-Änderung, keine Browserprüfung, keine Produktionsfreigabe.

### 145 Basis
234 Basistests, 242 Node-Tests bestanden. Build: vite fehlt. Keine Browser-/DB-Prüfung, keine Migration. CRM-Auswertung begrenzt; keine Produktionsfreigabe.

## 155 Basis
242 Basistests, 250 Node-Tests nach Erweiterung. Build: vite not found. Keine Migration oder Browser-/DB-Freigabe.

### 165 Basis
250 Basistests und 258 Tests nach Erweiterung erfolgreich (`npm test`). `npm run build`: vite not found. Keine Migration, keine Browser-/DB-Prüfung. Standortplanung rein lokal im React-Zustand; JSON-Feldliste ist keine Datenschutzgarantie. Keine Produktionsfreigabe.

### 175 Basis
266/266 Node-Tests, acht neue Tests für QR und ICS. Produktionsbuild nicht möglich (vite fehlt); keine Browser-, RLS- oder iOS-Integrationsprüfung. Keine Produktionsfreigabe. Bestehende Offline-, Push- und Unterschriftsfunktionen nicht erweitert. Keine Migration.

## 185 Basis
269 Node-Tests bestanden. 45 Migrationsdateien statisch geprüft, Storage-Migration 002 bewusst nur Supabase. Offline-Installation ENOTCACHED; Build vite not found. Keine E2E-, SQL-, Restore- oder Sicherheitsabnahme. CI-Audit ergänzt, nicht ausgeführt.

## 195 Basis
276 Node-Tests bestanden; Migration 046 und Browser ungeprüft, Build: vite nicht gefunden. Keine Produktionsfreigabe.

## 205 Basis
284 Node-Tests bestanden. Build: vite nicht gefunden. Keine Browser-/DB-Abnahme. Neue reine Szenariorechner ohne Schreibzugriff oder Migration.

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
