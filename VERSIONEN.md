# Frühere Entwicklungsstände (017 bis 416)

Bis Dezember 2026 standen diese Notizen in der README. Neuere Stände: [ENTWICKLUNG.md](ENTWICKLUNG.md).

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
