# Installation – Release-Kandidat 385 (nicht freigegeben)

1. Node 22 und npm installieren. ZIP je Betrieb separat entpacken. `npm ci` mit Registry-Zugang ausführen.
2. Demo ohne echte Kundendaten: `npm run demo -- --host 127.0.0.1`. Für statische Demo `npm run build:demo`; Ausgabe dist-demo.
3. Je Betrieb eigenes Supabase-Testprojekt und getrennte HTTPS-Website. Migrationen 001–048 auf leerer Testdatenbank in Reihenfolge ausführen; Upgrade separat testen. Auth, Storage und Edge Functions nach README konfigurieren. Keine produktiven Daten für Tests.
4. `.env.example` als `.env.local` kopieren, echte Projekt-URL und öffentlichen Anon-/Publishable-Key eintragen. Kein Service-Role-Key, kein VITE_DEV_JWT, kein VITE_DEMO=1. Keine Geheimnisse in VITE-Variablen.
5. `node scripts/release-check.mjs` und `npm audit --audit-level=high` ausführen. CI verwendet ausschließlich Platzhalter; deren Build ist nicht für Deployment bestimmt.
6. `npm run build` mit der jeweiligen echten Betriebskonfiguration; nur dist/ auf der jeweiligen HTTPS-Website bereitstellen. dist-demo niemals als Produktionsanwendung verwenden.
7. Benutzer, Rollen, Firmendaten, Steuern, Nummernkreise und Anfangsbestände fachlich prüfen. Vor Freigabe FREIGABE.md und RESTORE.md vollständig abarbeiten.

Die Konfigurationsprüfung ist formal, keine Schlüsselvalidierung beim Anbieter. Keine produktive Installation oder Wiederherstellung wurde ausgeführt.

## Build-Diagnose (395)
Node.js 22 oder neuer ist wegen der fixierten Supabase-Pakete erforderlich. Auf einem Rechner mit Registry-Zugang im Projektordner `npm ci` ausführen, anschließend `npm run check:build`, `npm test` und `npm run build:demo`. Die statische Paketprüfung ersetzt keine Installation und keinen Build. In dieser Umgebung scheitert die DNS-Auflösung von registry.npmjs.org; 123 nicht-optionale Lockfile-Pakete fehlen. Keine Abhängigkeiten wurden entfernt oder aktualisiert.

Nach erfolgreichem Demo-Build: `npm exec --offline -- vite preview --outDir dist-demo --host 0.0.0.0` im vertrauenswürdigen lokalen WLAN. Artefaktprüfung separat: `node scripts/demo-artifact-check.mjs dist-demo`. Keine echten Kundendaten in der Demo verwenden.
