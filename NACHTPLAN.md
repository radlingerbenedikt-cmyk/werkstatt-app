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
- [ ] Einstellungen am Handy (15.000 px): in Bereiche gliedern, die man aufklappt
- [ ] Nachkalkulation und Steuerberater am Handy (15.000 und 26.000 px): kompakte Karten, lange Listen kürzen
- [ ] Alle übrigen Seiten auf Abfragen prüfen, die nacheinander statt gleichzeitig laufen
- [ ] Übersicht am Handy (7.700 px): prüfen, was man morgens wirklich braucht

## Für den Morgen (braucht dein Ja)
- Migrationen 097 bis 099 in Supabase einspielen, danach neue Version bei Netlify
- Plan für den Skin „Cupertino“ freigeben: siehe CUPERTINO-PLAN.md, am Ende stehen drei Fragen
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
| `stand-491` | Leitstand kurz und geordnet |
| `stand-492` | Preisfelder einheitlich mit zwei Nachkommastellen |
| `stand-493` | Karten mit der Tastatur verschieben |
| `stand-494` | Kundenakte und Rechnung am Handy aufgeräumt |
| `stand-495` | Check-in am Handy kürzer: Bereiche klappen nacheinander auf |
| `stand-496` | GitHub: hängender Browser-Download wird neu versucht |
| `stand-497` | Monatsübersicht: Was Kleinigkeiten und Mehraufwand gebracht haben |
| `stand-498` | Lange Listen zeigen erst den Anfang, Rest auf Knopfdruck |
| `stand-499` | Leitstand lädt schneller |
| `stand-500` | Plan für den Skin „Cupertino“ geschrieben, nichts gebaut |
