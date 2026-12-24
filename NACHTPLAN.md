# Nachtplan

## Regeln für jeden Schritt
1. Ein Punkt = ein kleiner Schritt = ein Commit = ein Rückkehrpunkt (`stand-NNN`).
2. Erst alle Tests grün (`node --test`, Datenbank, Praxis, Browser), dann hochladen, dann GitHub-Prüfung abwarten. Rot: zuerst reparieren, sonst mit `git revert` zurücknehmen. Nichts Neues auf Rotem bauen.
3. Nichts löschen: keine Seiten, Funktionen oder Daten entfernen. Geschichte nie umschreiben, kein `push --force`, alte Rückkehrpunkte bleiben.
4. Datenbank nur als neue, mehrfach ausführbare Datei in `supabase/migrations`. Sie darf nur ergänzen. Eingespielt wird nichts.
5. Nicht anfassen: echtes Supabase, Netlify, Konten, Schlüssel, Rechtstexte, Rechnungslogik und Zahlen.
6. Was eine Entscheidung braucht, kommt unter „Für den Morgen“ und wird übersprungen.
7. Keine neuen Bibliotheken.

## Zurückkehren
- Ansehen, ohne etwas zu verändern: auf GitHub unter „Tags“ einen Stand öffnen.
- Zurückholen: Claude sagen „geh zurück auf stand-486“. Das wird als neuer Schritt obendrauf gelegt, die neuere Fassung bleibt erhalten.

## Offen
- [ ] Leitstand ist rund 28.000 Pixel lang: Listen kürzen (Erste zeigen, „Alle zeigen“), Abschnitte einklappbar, nichts entfernen
- [ ] Preise in den Positionen einheitlich mit zwei Nachkommastellen anzeigen
- [ ] Terminplan und Tafel mit der Tastatur bedienbar (Karte anheben, verschieben, ablegen)
- [ ] Rechnung und Kunde am Handy so aufräumen wie den Auftrag
- [ ] Check-in am Handy: jeden Schritt ansehen, Unnötiges einklappen
- [ ] Auswertung für den Chef: Was haben Kleinigkeiten und Mehraufwand im Monat gebracht?
- [ ] Alle Seiten mit 600 Autos und 15 je Woche durchgehen: Geschwindigkeit, Übersicht
- [ ] Skin „Cupertino“: nur den Plan mit betroffenen Dateien schreiben, noch nichts bauen

## Für den Morgen (braucht dein Ja)
- Migrationen 097 bis 099 in Supabase einspielen, danach neue Version bei Netlify
- Plan für den Skin „Cupertino“ freigeben
- Speisekarte mit echtem Handscanner erproben

## Erledigt
| Rückkehrpunkt | Was |
|---|---|
| `stand-485` | Stempeluhr, vor dem neuen Bühnenplan |
| `stand-486` | Bühnenplan, Ziehen mit Uhrzeit, EK-Preise, Auftrag am Handy |
| `stand-487` | Speisekarte und Scannen |
| `stand-488` | Scannen in der Halle versteht Bühnen-Aufkleber und Kartennummern |
| `stand-489` | Erinnerung an Kleinigkeiten beim Fertigmelden |
| `stand-490` | Bühnenplan zum Ziehen auch im Leitstand |
