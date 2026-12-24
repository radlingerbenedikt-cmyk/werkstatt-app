# Plan: Skin „Cupertino“

Stand 24.12.2026. Hier ist noch **nichts gebaut**. Der Plan wartet auf dein OK.

## Kurz gesagt
- „Cupertino“ wird ein weiterer Skin in der vorhandenen Auswahl unter Einstellungen. Alle bisherigen Skins bleiben, der heutige Standard heißt dann „Classic“ und sieht aus wie jetzt.
- Es braucht **keine neue Bibliothek**. Alles geht mit dem, was Browser heute können.
- Rechnungslogik, Datenbank und Nummern werden nicht angefasst.
- Zuerst kommen Grundbausteine und die Auftragsseite. Die siehst du dir an, erst danach folgen die anderen Seiten.

## Was schon da ist
| Wunsch | Stand |
|---|---|
| Skins umschalten, hell/dunkel/automatisch | Vorhanden: 10 Skins, Lesbarkeit wird automatisch geprüft |
| Ziehen mit Maus und Finger, Karte hebt ab, Rand scrollt, Escape | Vorhanden |
| Ziehen mit der Tastatur | Seit Stand 493 |
| Rückgängig in Meldungen | Beim Ziehen und Buchen vorhanden |
| Positionstabelle bei 1080 px abgeschnitten | Behoben. Gemessen bei 390, 768, 900, 1024, 1080, 1200 und 1440 px: nichts ragt hinaus |
| Bewegung reduzieren | Vorhanden, gilt für die ganze App |

## Was fehlt
- Einheitliche Werte für Abstände, Radien und Bewegung. Heute stehen Radien an rund 120 Stellen einzeln in `styles.css`, dazu 483 Stilangaben direkt in den Seiten.
- Dialoge als Blatt von unten, wegwischbar, mit Nachfrage bei ungespeicherten Eingaben. **Heute schließt ein Klick neben den Dialog ihn ohne Nachfrage.**
- Knöpfe mit Druck-, Lade- und Erfolgszustand.
- Schieben zum Bestätigen, Platzhalter beim Laden, sanftes Hervorheben, weich laufende Beträge, fließender Übergang von der Karte in den Auftrag.
- Beim Ziehen weichen andere Karten noch nicht aus, und bei einem Fehler gleitet die Karte nicht sichtbar zurück.

## Schritte
### 1. Grundlage (keine sichtbare Änderung in Classic)
| Datei | Was |
|---|---|
| `src/styles.css` | Gemeinsame Werte für Radien, Abstände, Schatten und Bewegung: 120 ms Klick, 220 ms klein, 340 ms Blatt und Seite. Feste Radien darauf umstellen |
| `src/skins.css` | Cupertino hell und dunkel: Systemschrift, große Titel, gruppierte Listen, Orange nur für die Hauptaktion, Unschärfe nur bei Navigation, Blatt und Menü |
| `src/lib/skins.js`, `index.html`, `src/lib/theme.js` | Neuer Eintrag, Umbenennung des Standards in „Classic“. Gespeicherte Auswahl bleibt gültig |
| `src/SkinWahl.jsx` | Vorschau |

### 2. Bausteine
| Datei | Was |
|---|---|
| `src/ui.jsx` | `Btn` (Druck, Laden, Häkchen), `Modal` (Blatt, Wischen, Nachfrage), `Loading` (Platzhalter), Meldungen. Wirkt auf 538 Knöpfe und 66 Dialoge, ohne die Seiten zu ändern |
| `src/Schieber.jsx` (neu) | Schieben zum Bestätigen. Tastatur: halten oder Pfeil rechts bis zum Ende, Loslassen vorher geht zurück |
| `src/Betrag.jsx` (neu) | Weich laufende Beträge. Vorleseprogramme hören nur den Endwert |
| `src/lib/ziehen.js`, `src/lib/zugbild.js` | Ausweichen, Einrasten, Zurückgleiten bei Fehler |

### 3. Auftragsseite komplett, dann zeigen
`src/pages/Auftraege.jsx`, `src/Positionen.jsx`, `src/ZusatzKarte.jsx`, `src/Annahme.jsx`, `src/AuftragsTafel.jsx`. Ich zeige dir Bilder am PC, iPad und iPhone, hell und dunkel. **Hier warte ich auf dein zweites OK.**

### 4. Übrige Seiten in dieser Reihenfolge
1. Übersicht, Halle, Terminplan, Leitstand
2. Kunden, Rechnungen, Check-in, Scannen, Stempeluhr
3. Einkauf, Lager, Reifen, Leihwagen
4. Auswertungen und Einstellungen

Jeder Block ist ein eigener Stand mit Rückkehrpunkt.

## Geprüft wird nach jedem Schritt
Alle vorhandenen Tests, Lesbarkeit in jedem Skin, keine Seite breiter als 360 px, Ziehen mit Maus, Finger und Tastatur, keine Fehler in der Konsole. Dazu ein Bildvergleich, dass „Classic“ gleich geblieben ist.

## Risiken
- **Dialoge:** 66 Stück hängen an einem Baustein. Das neue Blatt gilt deshalb zuerst nur im Skin Cupertino.
- **Übergang Karte zu Auftrag:** Geht nur in neueren Browsern fließend. Ältere wechseln wie heute.
- **Tempo:** Unschärfe kostet auf alten Handys Leistung. Sie bleibt auf drei Stellen beschränkt.

## Drei Entscheidungen für dich
1. **Wo soll man schieben?** Du hattest „Rechnung erstellen“ genannt. Dieser Knopf legt aber nur einen Entwurf an, den man noch ändern kann. Endgültig ist erst „Festschreiben“. **Mein Vorschlag:** schieben bei „Festschreiben“ und „Stornieren“, „Rechnung erstellen“ bleibt ein normaler Knopf.
2. **Nachfrage bei ungespeicherten Eingaben:** Soll die auch in Classic gelten? **Entschieden am 24.12.2026:** ja, gilt überall (Stand 542).
3. **Standard für neue Nutzer:** **Mein Vorschlag:** Classic, bis du Cupertino im Alltag erprobt hast.
