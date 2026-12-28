/** Sicherung zurückspielen, Schritt für Schritt. Dieselben Befehle wie in der README, Abschnitt 9 (geprüft im Test) */
export const ERNSTFALL = [
  ['Üben, einmal im Vierteljahr', [
    'In der App unter Einstellungen → Datensicherung eine Sicherung mit Passwort erstellen. Sie landet im Ordner „Downloads“.',
    'Am Computer mit dem Projektordner im Terminal eingeben: npm run sicherung-ueben',
    'Das Sicherungspasswort eingeben. Die Sicherung wird in eine leere Übungs-Datenbank eingespielt, bei Supabase ändert sich nichts.',
    'Steht am Ende, dass alles stimmt: Datum und Name hier notieren.',
  ]],
  ['Im Ernstfall', [
    'Ruhe bewahren und nichts löschen. Das alte Projekt bleibt stehen, zurückgespielt wird nur in ein neues, leeres.',
    'Neues Supabase-Projekt anlegen, alle Migrationen einspielen (README, Schritte 1 bis 3) und das eigene Konto anlegen.',
    'Die neueste Sicherung in den Projektordner legen und im Terminal eingeben: node scripts/wiederherstellen.mjs <sicherung.zip>. Liegt sie außer Haus: node scripts/wiederherstellen.mjs --speicher',
    'In Supabase unter „Connect“ die Verbindungsadresse kopieren und eingeben: psql "<Verbindungsadresse>" -v ON_ERROR_STOP=1 -f wiederherstellung/daten.sql. Entweder kommt alles an oder nichts.',
    'Die Ordner aus wiederherstellung/belege/ in Supabase unter Storage → belege hochladen. Die Namen bleiben gleich.',
    'Den Ordner wiederherstellung/ löschen. Er enthält Kundendaten ohne Verschlüsselung.',
    'In der App prüfen: Zahl der Kunden, letzte Rechnungsnummer, eine alte Rechnung öffnen. Seit der Sicherung gelöschte Kunden noch einmal löschen.',
  ]],
]
