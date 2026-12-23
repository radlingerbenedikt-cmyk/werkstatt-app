# Checkliste vor dem Echtbetrieb

Stand: 23.12.2026. **Da** = in App oder GitHub eingebaut und getestet. **Du** = geht nur in deinen Konten.

| Thema | Stand | Wo / was fehlt |
|---|---|---|
| Automatische Prüfung bei jedem Push | Da | GitHub Actions: Tests, Browser, iPhone, E-Rechnung, Edge Functions, CodeQL |
| Einzel-, Rauch- und Wiederholungstests | Da | `tests/`, Datenbanktests `supabase/test_*.sql`, Praxisfälle `TESTFAELLE.md` |
| Mehrere Geräte | Da | Chrome am PC und in Handybreite, Safari-Technik als iPhone 15. Echte Geräte: **Du** |
| Langsames Netz, kein Netz | Da | Praxisfall E9, Warteschlange für die Halle |
| Barrierefreiheit | Da | `tests/e2e/barrierefrei.spec.js` (WCAG 2.1 AA, automatisch prüfbarer Teil) |
| Anmeldung an jeder Schnittstelle | Da | Datenbankrechte, `_shared/zugriff.js`; nach dem Einspielen `supabase/pruefen.sql` |
| Obergrenzen für Aufrufe | Da | Mail und KI je Konto, öffentliche Formulare |
| Abhängigkeiten prüfen | Da | `npm audit` bei jedem Push, Dependabot wöchentlich |
| Schlüssel nicht im Repo | Da | `tests/geheimnisse.test.js` |
| Schlüssel tauschen | – | Keiner bekannt durchgesickert. Falls doch: Supabase → Settings → API Keys |
| Fehlererfassung und Alarm | Da | Einstellungen → App-Fehler, Übersicht „Heute zu tun“ (Migration 095) |
| Protokoll | Da | Änderungsprotokoll, Sicherheitsereignisse |
| Datensicherung und geübte Rückspielung | Da | Nachtsicherung; `npm run sicherung-ueben` |
| Kopie außer Haus | **Du** | Speicher-Anbieter wählen, README Schritt 9 |
| Zurück nach schlechter Version | Da | Netlify → Deploys → alte Version → „Publish deploy“. Die Datenbank geht nicht mit zurück: vorher sichern |
| Testumgebung | Teilweise | Demo und nachgebautes Supabase. Zweites Supabase-Projekt: **Du**, `TEST-SUPABASE.md` |
| Erreichbarkeit überwachen | **Du** | z. B. UptimeRobot auf die Netlify-Adresse |
| Kostengrenzen | **Du** | Supabase: Spend Cap; Netlify: Usage; Anthropic: Spend limit (erst mit KI) |
| Eigene Domain, Verschlüsselung | **Du** | HTTPS ist an. Eigene Adresse in Netlify → Domain management |
| E-Mail-Echtheit (SPF, DKIM, DMARC) | **Du** | Einträge beim Domain-Anbieter, bevor die App Mails verschickt |
| Passwort vergessen und ändern | Da, **Du** | Site URL und SMTP eintragen, README Schritt 3 |
| E-Mail bestätigen | Entfällt | Keine Selbstregistrierung: Konten legt der Chef an |
| Seite nicht gefunden, Absturz, leer, lädt | Da | `NichtGefunden.jsx`, `Absturz.jsx` |
| Belege per KI | Da | Ersatzmodell, Zeitgrenze, abgeschnittene Antworten, präparierte Belege: `tests/ki.test.js` |
| KI-Trefferquote messen | Offen | Braucht API-Schlüssel und echte Belege |
| Impressum, Datenschutz | Da, **Du** | Texte vom Anwalt prüfen lassen; Verträge mit Supabase, Netlify und Mail-Anbieter |
| Auskunft und Löschung | Da | Einstellungen → Datenschutz |
| Cookie-Hinweis | Entfällt | Keine Werbe- oder Statistik-Cookies, nur technisch Nötiges |
| Besucherstatistik | Bewusst nicht | Bräuchte Einwilligung und bringt einer internen App nichts |
| Suchmaschinen (Sitemap, strukturierte Daten) | Bewusst nicht | Die App ist auf „nicht aufnehmen“ gestellt. Das gehört auf die Firmen-Webseite |
| Geschwindigkeit messen | Da | Start über 15 Sekunden erscheint unter App-Fehler; Obergrenze für die Größe des Startpakets bei jedem Bauen |
| Rechte je Mitarbeiter | Da | Einstellungen → Zugänge → Rechte (Migration 096) |
