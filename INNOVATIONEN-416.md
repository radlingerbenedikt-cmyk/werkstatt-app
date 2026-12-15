# Workshop OS · Innovationen 416

## Dashboard-Integration

- Ein neuer Schnellzugriff verbindet Check-in, Hallenarbeit, Leitstand und Planung.
- Die Karte „Innovationen im Arbeitsfluss“ führt direkt zu den vorhandenen Fahrzeugchecks, Auftragsfotos, Diktat- und Freigabeabläufen sowie zur Termin- und Materialplanung.
- Der Darstellungswechsel (automatisch, hell, dunkel) ist auf dem Dashboard erreichbar.

## Qualitäts-Challenge

- Vier optionale Tagesziele belohnen Fahrzeugdokumentation, vorherige Kundenfreigabe, Zeiterfassung und eine festgehaltene Übergabe.
- Punkte sind nur eine freiwillige Selbsteinschätzung. Sie ändern keine Auftrags-, Zeit- oder Rechnungsdaten.
- Der Stand wird getrennt nach Benutzerkonto und lokalem Kalendertag auf diesem Gerät im Browser gespeichert. Er wird nicht synchronisiert.

## Prüfung

- `npm test`: 409 Tests bestanden.
- `npm run build`: in der bereitgestellten Umgebung nicht ausführbar, weil Vite nicht installiert ist.
- `npm ci --offline`: nicht möglich, da mindestens ein benötigtes Paket (`yargs-parser@18.1.3`) im lokalen Cache fehlt.
