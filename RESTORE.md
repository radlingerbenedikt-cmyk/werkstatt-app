# Wiederherstellungsprobe (Anleitung, nicht ausgeführt)

Die Befehle stehen in der README, Abschnitt 9, „Wiederherstellen“.

> **Datenschutz:** Eine Sicherung enthält auch Kunden, die danach gelöscht wurden. Nach dem Wiederherstellen die Löschungen seit dem Sicherungstag wiederholen (vorher die Liste unter „Datenschutz“ notieren).
1. Verantwortliche Person und Wiederherstellungsziel festlegen. Pro Firma eigenes isoliertes Supabase-Testprojekt verwenden; Versand und geplante Jobs deaktivieren.
2. Anbieter-Backup bzw. vollständigen Datenbankexport, Storage-Objekte, Auth-Konfiguration und Edge-Function-Konfiguration getrennt sichern. Geheimnisse ausschließlich im Secret-Manager halten. App-ZIP allein ist kein vollständiges Backup.
3. Sicherungszeitpunkt, Prüfsummen, Zugriffsschutz und Vollständigkeit protokollieren. App-interne ZIP-Prüfung ist kein Nachweis einer vollständigen Wiederherstellung.
4. Mit dem zum Sicherungsformat passenden offiziellen Supabase-Wiederherstellungsverfahren in das Testprojekt einspielen. Niemals das laufende Projekt überschreiben. Storage und Konfiguration separat wiederherstellen.
5. Tabellenzahlen, Stichproben, Rechnungsnummern, Hash-Kette, PDF-Prüfsummen, Auth/RLS und Verknüpfungen gegen die Quelle prüfen. Versand deaktiviert lassen.
6. Dauer, Datenverlustzeitraum, Abweichungen und Verantwortliche dokumentieren. Erst nach fachlicher Freigabe eine produktive Wiederherstellung planen.
