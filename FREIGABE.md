# Freigabeprotokoll – Stand 385 Release-Kandidat
**NICHT für Produktion freigegeben.**

Lokal: Node 22.16.0, 396 Node-Tests bestanden. 48 nummerierte Migrationen vorhanden; Demo-Referenzen geprüft (002 Storage nur Supabase). Keine SQL-Ausführung. npm ci --offline: ENOTCACHED yargs-parser; Build: vite not found. Kein psql, pg_dump oder Deno im Prüfcontainer.

## Abnahme vor Installation (offen)
- [x] npm ci, node scripts/release-check.mjs und npm audit --audit-level=high auf Rechner mit Registry-Zugang ausführen (Stand 417, GitHub Actions grün, 0 Schwachstellen).
- [ ] (Vorstufe erledigt: Migrationen 001–050 und alle SQL-Tests laufen in PGlite mit Supabase-Rollen, siehe tests/datenbank.test.js.) Zwei getrennte Supabase-Testprojekte, Migrationen 001–048 in Reihenfolge, Upgrade und Wiederholung testen. SQL-Tests ausschließlich auf Wegwerf-Datenbanken.
- [ ] Auth/RLS/RPC/Storage/Edge Functions mit anonymen und unterschiedlich berechtigten Nutzern prüfen; keine Service-Role-Schlüssel im Browser. Rollenmatrix und Rechtevergabe fachlich abnehmen.
- [ ] Rechnung, Storno, Nummernkreise, Hash-Kette, PDF-Archiv, Offline-Doppelverarbeitung und Exporte testen.
- [ ] Backup und Restore in isoliertem Ziel nach RESTORE.md erproben.
- [ ] Centro-Faktura-Testexport anonymisieren; Spalten, Dubletten, Summen und Anfangsbestände prüfen; keine historischen Rechnungen neu festschreiben.
- [ ] Browser/iPhone, Demo-Neuaufbau, Datenmengen, Ladezeiten und Pagination messen.
- [ ] Verfahrensdokumentation mit tatsächlichen Betriebsabläufen, Aufbewahrung, Verantwortlichen und Änderungen vervollständigen und fachlich abnehmen.
- [ ] Je Betrieb getrennte Konfiguration, HTTPS, Testbelege, schriftliche Freigabe.

CI ist nicht ausgeführt; ein grüner Frontend-Workflow ersetzt keine Abnahme.

## Stand 395 – Build-Diagnose
Node 22 als Mindestversion deklariert; neuer Befehl npm run check:build. 399 Node-Tests bestanden, Preflight ohne Fehler. Registry-DNS nicht verfügbar, 123 nicht-optionale Pakete fehlen, Vite fehlt. Produktions- und Demo-Build fehlgeschlagen; keine Freigabe.
