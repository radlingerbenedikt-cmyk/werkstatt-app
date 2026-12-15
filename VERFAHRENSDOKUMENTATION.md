# Verfahrensdokumentation – Arbeitsentwurf, Stand 365
Keine GoBD-Bescheinigung. Je Betrieb separat vervollständigen und freigeben.

## Verantwortlichkeiten (offen)
Betrieb, verantwortliche Person, Vertretung, Steuerberater, Hosting, Zugriffsrollen, Aufbewahrungs- und Löschkonzept dokumentieren.

## Ablauf und Kontrollen
- Entwurf prüfen, festschreiben, Rechnungsnummer und Hash-Kette kontrollieren. Korrektur festgeschriebener Rechnungen durch Storno; keine direkte Änderung.
- PDF-Archiv: Metadaten sind kein Prüfnachweis. Originalprüfung in Rechnungsdetails liest gespeicherte Bytes und vergleicht SHA-256. Fehlende Originale und Abweichungen dokumentieren; nicht still ersetzen.
- Monatlich Hash-Kette in Einstellungen prüfen; Ergebnis, Zeitraum, Prüfer und Maßnahmen separat dokumentieren.
- DATEV-Export: Zeitraum, Umfang, Konten, Summen, Doppelexporte und Importbestätigung mit Steuerberater abstimmen. Generierte XML-Dateien nicht mit archivierten Originalen gleichsetzen.
- Backup und Wiederherstellung gemäß RESTORE.md praktisch prüfen. Datenbank, Storage und Zugriffsrechte einbeziehen.
- Änderungen: Versionsstand, Migrationen, Testergebnisse und Freigabe dokumentieren; siehe ENTWICKLUNG.md und FREIGABE.md.

## Abnahme (offen)
SQL-Tests, parallele Nummernvergabe, Storno, Buchungsintegrität, Audit-Zugriffe, PDF-Archiv einschließlich unterbrochener Ablage, DATEV-Testimport, Aufbewahrung und Datenzugriff, Wiederherstellung und organisatorische Kontrollen. Ergebnisse und Verantwortliche ergänzen.
