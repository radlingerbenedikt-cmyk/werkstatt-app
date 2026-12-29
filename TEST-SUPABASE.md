# Test auf Supabase – Checkliste (Stand 425)

Diese Anleitung bringt die Änderungen seit Stand 416 auf ein echtes Supabase-Projekt und prüft sie.
Dauer: etwa 30–45 Minuten.

## 0. Vorher: sicher testen

- **Am besten zuerst in einem zweiten, leeren Supabase-Projekt testen** (der kostenlose Tarif erlaubt zwei Projekte).
  Dort alle Migrationen `001` bis `106` der Reihe nach einspielen und eine eigene `.env` mit der Test-Adresse benutzen.
  Erst wenn dort alles läuft, das echte Projekt aktualisieren.
- Wenn du direkt das echte Projekt aktualisierst: vorher **Einstellungen → Datensicherung → Sicherung herunterladen**
  und in Supabase unter **Database → Backups** prüfen, dass es ein aktuelles Backup gibt.

## 1. Datenbank aktualisieren

Im Supabase-Dashboard → **SQL Editor**: nacheinander Inhalt einfügen → **Run**
(bei einem bestehenden Projekt nur die, die noch fehlen; jede Datei darf mehrfach laufen):

| Datei | Was sie tut |
|---|---|
| `049_wareneingang_auftrag.sql` | Wareneingang direkt einem Auftrag zuordnen |
| `050_api_schutz_2.sql` | Öffentlicher Schlüssel darf nur noch Portal/Freigabe/Online-Termin |
| `051_zeit_idempotent.sql` | Zeiterfassung offline ohne doppelte Einträge |
| `052_freigabe_frage_ablauf.sql` | Abgelaufene Freigabe-Links gesperrt |
| `053_belege_speicher.sql` | Belegablage: nur PDF/Bilder bis 20 MB, feste Ordner |
| `054_mitarbeiter_zugang.sql` | Zugang nur für freigeschaltete Mitarbeiter |
| `055_rechte_ausdruecklich.sql` | Rechte ausdrücklich vergeben – **in neuen Supabase-Projekten Pflicht**, sonst „permission denied“ |
| `056_zugang_protokoll.sql` | Freischaltungen/Sperren im Änderungsprotokoll |
| `057_push_endpunkt.sql` | Push-Abos nur mit HTTPS-Endpunkt |
| `058_belege_automatisch.sql` | Belege aus dem Postfach automatisch einordnen (Rechnung/Lieferschein, FIN → Auftrag), Teile zuordnen |
| `059_fin_eindeutig.sql` | „FIN passt“ nur bei genau einem offenen Auftrag |
| `060_leihwagen_dokumente.sql` | Leihwagen, Miet-/Leihverträge, Unfallakte, Versicherungsdokumente |
| `061_altteil_steuersaetze.sql` | Altteilsteuer, besondere Steuerfälle, eigene Steuersätze |
| `062_ansichten_schutz.sql` | Auswertungen beachten den Mitarbeiter-Schutz |
| `063_teilebestellung.sql` | Warenkorb vom Großhändler in den Auftrag, Bestellung am Auftrag, Lieferschein ohne doppelte Position |
| `064_teilebestellung_haerten.sql` | Bestellnummern gelten je Händler, Lösen einer Lieferung löscht kein bestelltes Teil |
| `065_schutzebenen.sql` | Zwei-Faktor-Anmeldung, Chef-Rechte, Schutz vor Massenlöschung |
| `066_altteile_einzelzuordnung.sql` | Austauschteile stehen von selbst unter Rückgabe, Teile einzeln zuordnen und zurücknehmen |
| `067_datenschutz.sql` | Datenschutz: Auskunft, Löschen, Fristen, Einwilligungen; Fernabmeldung; Protokoll und Sicherung nur für Chefs |
| `068_impressum_widerruf.sql` | Impressum, Online-Widerruf, Auftragsbestätigung |
| `069_alarm_grenzen.sql` | Geräteliste, Alarm, Bestätigung vor heiklen Aktionen, Obergrenzen, Sicherung repariert |
| `070_eigene_pruefung.sql` | Interne Funktionen prüfen das Konto selbst, Urheber fälschungssicher, alte Links laufen ab |
| `071_tickets_neuigkeiten.sql` | Tickets, Zähler für Neues, eigene Übersicht je Konto |
| `072_loeschrechte_kontoalarm.sql` | Kunden und Aufträge nicht mehr löschbar, Alarm bei Passwort-, E-Mail- und Faktor-Änderung |
| `073_notsperre_zeiten.sql` | Notsperre für alle Zugänge, Zugangszeiten für Mitarbeiter |
| `074_ueberschreibschutz.sql` | Bremse gegen massenhaftes Überschreiben für alle Tabellen |
| `075_kundenlink_ablauf.sql` | Kundenlinks gelten 12 Monate, neue Aufträge verlängern |
| `076_nachtsicherung.sql` | Nachtsicherung in kleinen Schritten, auf Wunsch mit Kopie außer Haus; Fotos nicht mehr doppelt im Protokoll |
| `077_durchsicht.sql` | Durchsicht beim Check-in mit Zusatzangeboten; Tickets werden beim Anonymisieren eines Kunden jetzt mit geleert |
| `078_gueltige_werte.sql` | Ungültige Zahlen und Daten werden überall abgewiesen; Durchsicht von mehreren Handys ohne Verluste |
| `079_eingaben.sql` | Fotos nur als eingebettete Bilder, Texte und Daten begrenzt, E-Mail-Adressen ohne Zeilenumbrüche |
| `080_echtheit.sql` | Freigaben und Kundennachrichten kommen nur über den Kundenlink; Zeiten für Online-Termine werden geprüft |
| `081_abrechnung.sql` | „Abgerechnet“ nur über die Rechnung, abgerechnete Positionen fest, Zahlungen auf Datum und Betrag geprüft |
| `082_nachweise.sql` | Buchungen, Unterschriften und Versand tragen die echte Zeit und den echten Namen; Bankzuordnung nur mit passender Zahlung |
| `083_verfuegbarkeit.sql` | Index für jede Verknüpfung (schnell auch mit vielen Daten); Arbeitszeiten und Fotos nicht in der Zukunft |
| `084_plausibel.sql` | Steuersätze und DATEV-Einstellungen nur für Chefs; Grenzen für Gebühren, Zinsen, Steuersätze und Beträge |
| `085_vollstaendig_loeschen.sql` | Beim Löschen eines Kunden bleiben keine Reste; Löschfrist für E-Mail-Verlauf, Leihverträge und Widerrufe |
| `086_nichts_doppelt.sql` | Auftrag nur einmal abrechnen; Zahlung, Lager, Bonus und Mahnung nicht versehentlich doppelt |
| `087_ganz_oder_gar_nicht.sql` | HU-Abrechnung in einem Zug; Scannen und Notizen verlieren nichts bei gleichzeitiger Arbeit |
| `088_in_einem_zug.sql` | E-Rechnung, Bestellung und Sammelrechnung entstehen ganz oder gar nicht |
| `089_dienst_zugang.sql` | Nachtsicherung, Postfach-Abruf, Kundenbestätigung und Push kommen durch die Zugangsprüfung |
| `090_pflichtangaben_zeit.sql` | Rechnung nur mit vollständigen Werkstattangaben; Rechnungsdatum und Nummern in deutscher Zeit |
| `091_zuordnung_grenzen.sql` | Online-Termin nicht mehr allein nach Kennzeichen zugeordnet; Auto und Rechnung passen zum Kunden; Grenzen gegen Tippfehler |
| `092_halterwechsel.sql` | Verkauftes Auto beim neuen Halter mit FIN anlegen; HU-Prüfung, Nachricht und Reifen passen zu Kunde und Auftrag |
| `093_push_nur_mitarbeiter.sql` | Push-Nachrichten nur an Geräte freigeschalteter Konten, keine während der Notsperre |
| `094_kein_veralteter_stand.sql` | Ein Gerät mit altem Stand überschreibt keine gebuchte Bankzuordnung, bestätigte Anfrage oder gelieferte Bestellung; Uhr hält bei „Fertig“ an |
| `095_app_fehler.sql` | Abstürze der App landen ohne Namen und Kennzeichen beim Chef (Einstellungen → App-Fehler); Mitarbeiter sehen die Liste nicht |
| `096_rechte.sql` | Neues Konto sieht keine Rechnungen und keine Bank; angekreuzte Bereiche gehen auf; Verkaufspreis ändern wird ohne „Preise“ abgelehnt |
| `097_autos_der_woche.sql` | Auftrag merkt sich Angebot (offen, verschickt, zugesagt) und seit wann das Auto auf dem Hof steht |
| `098_stempeluhr.sql` | Zwei Mechaniker am selben Auto haben je eine Uhr; Ausstempeln betrifft nur die eigene; Namen der Kollegen sieht nur ein Chef |
| `099_speisekarte.sql` | Nummer und Lagerteil per Scan buchen; doppelt gesendet zählt einmal; gleiche Arbeit erhöht die Menge; Zurücknehmen; fremde Konten und abgeschlossene Aufträge gesperrt |
| `100_etikettvorlagen.sql` | Vorlage anlegen, Name nur einmal, nicht löschbar, Änderungen im Protokoll; fremde Konten und ohne Anmeldung gesperrt |
| `101_fahrzeugschein.sql` | Angaben aus dem Fahrzeugschein speichern; nicht löschbar, Änderungen im Protokoll; Anonymisieren entfernt sie; fremde Konten und ohne Anmeldung gesperrt |
| `102_push_ausloeser.sql` | Neue Meldung ruft push-senden mit eigenem Schlüssel; ohne Vault, ohne Adresse oder bei Netzfehler bleibt die Meldung erhalten; Schlüssel für Mitarbeiter unlesbar |
| `103_mechaniker_berater.sql` | Zwei leere Spalten am Auftrag; Leerzeichen und zu lange Namen werden abgelehnt, alte Aufträge bleiben unverändert |
| `104_teamnamen.sql` | Neue leere Tabelle für Anzeigenamen; kein Name doppelt, fremde Namen ändert nur ein Chef, Protokolle behalten die E-Mail |
| `105_chat_loeschen.sql` | Löscht beim Einspielen nichts; Chat löschen nur mit Recht und Grund, Einwilligung im Portal nur mit gültigem Link |
| `106_auftraege_zusammenfuehren.sql` | Nur eine Funktion; Aufträge mit Rechnung, Freigabe, HU, Unfall oder Übergabe werden abgelehnt |
| `107_inhaber_notzugang.sql` | Niemand wird automatisch Inhaber; „Mein Konto schützen“ antippen, danach fehlt bei anderen Chefs der Knopf „Sperren“ für dieses Konto |
| `108_werkstatt_einrichten.sql` | Einstellungen → Werkstatt einrichten: Platz und Mitarbeiter anlegen; der Name steht am festen Platz in der Halle und beim Auftrag zur Auswahl. Ohne Recht „Einstellungen“ abgelehnt |
| `109_positionen_ordnen.sql` | Auftrag: Position mit der Maus an eine andere Stelle ziehen, Seite neu laden, die Reihenfolge stimmt |
| `110_portal_angebote.sql` | Angebot „Ins Kundenportal stellen“, Link als Kunde öffnen, bestätigen: Der Auftrag steht auf „zugesagt“, erst jetzt sieht der Kunde ihn unter „In der Werkstatt“ |
| `111_rechte_vorlagen.sql` | Einstellungen → Zugänge und Rechte: Rechte eines Mitarbeiters ändern, „Als Vorlage merken“; die Vorlage steht danach bei jedem Konto zur Wahl |
| `112_ordnung.sql` | Einstellungen → Menü ordnen: Punkt verschieben, auf einem zweiten Gerät mit demselben Konto neu laden, die Reihenfolge ist gleich |
| `113_zeit_je_arbeit.sql` | Stempeluhr → „Woran?“ antippen und eine Arbeit wählen; im Auftrag unter „Arbeitszeit“ steht die Zeit bei dieser Arbeit |
| `114_plausibel_korrigieren.sql` | Leihwagen → zurückgegebener Vertrag → „Rückgabe berichtigen“; unter Inventur lässt sich eine leere Zählung verwerfen |
| `115_portal_kalender.sql` | Einstellungen → Kunden und E-Mail: „Aussehen des Kundenportals“ umstellen und als Kunde ansehen; Terminplan → Buchung einrichten: Karte „Google Kalender“ ist da |
| `116_endkontrolle_erinnerung.sql` | Auto auf „Fertig“ setzen: Die Endkontrolle fragt nach; Einstellungen → Werkstatt einrichten: Liste ändern; Terminplan: „Morgen erinnern“ |
| `117_team_pflichten.sql` | Büro → Nachweise: Gerät anlegen und Prüfung eintragen; Büro → Team → Arbeitszeit einschalten, danach in der Stempeluhr Kommen und Gehen; mit einem zweiten Konto prüfen, dass nur die eigenen Zeiten zu sehen sind |
| `118_portal_nachweis.sql` | Portal-Link eines Kunden in einem privaten Fenster öffnen: Es erscheint nur der Name der Werkstatt und die Frage nach Postleitzahl und Hausnummer. Falsche Angaben öffnen nichts, nach fünf Versuchen ist eine Stunde Pause |
| `119_datenschutz_luecken.sql` | Kunde → Datenschutz → Auskunft als PDF: Angebote, Übergabe und Technik stehen mit drin. Unter Datenschutz → Löschfristen gibt es Arbeitszeiten, Posteingang und erledigte Vorgänge. Nichts löschen, was du noch brauchst |
| `120_portal_name.sql` | Portal-Link in einem privaten Fenster öffnen: Die Seite fragt auch nach dem Nachnamen oder der Firma. Mit falschem Namen öffnet sie nichts, auch wenn die Anschrift stimmt |

**Einfacher:** `node scripts/einspielen-buendeln.mjs` erzeugt im Ordner `einspielen/` wenige Teile zum Kopieren
(neues Projekt: alle; Update ab z. B. 049: `node scripts/einspielen-buendeln.mjs 049`). Teile der Reihe nach einfügen → Run.
Bei einem neuen Projekt läuft Teil 1 (Grundschema) nur **einmal** – bei einem Fehler dort nicht wiederholen, sondern melden.

**Von außen prüfen** (nur lesend, mit dem öffentlichen Schlüssel aus `.env.local`):
```bash
npm run check:live
```
Mit Webseite: `npm run check:live -- https://deine-app.netlify.app` – prüft zusätzlich die Sicherheits-Header.

Dann **`supabase/pruefen.sql`** einfügen → Run. Erwartet: überall **OK**, nur die letzte Zeile „Selbstregistrierung“ selbst ansehen.
Steht irgendwo **FEHLT**, sagt die Spalte „hinweis“, was zu tun ist.

## 2. Edge Functions neu hochladen

Im Terminal im Ordner `werkstatt-app` (Supabase-CLI angemeldet und mit dem Projekt verbunden):

```bash
supabase functions deploy mail-senden
supabase functions deploy lieferschein-lesen
supabase functions deploy postfach-abrufen
supabase functions deploy push-senden
supabase functions deploy datensicherung --no-verify-jwt
supabase functions deploy kunden-bestaetigung --no-verify-jwt
```

Dazu prüfen:
- **Cron `postfach-abrufen`:** Header `Authorization: Bearer <service_role-Schlüssel>` gesetzt.
- **Webhook `meldung` → `push-senden`:** „Add auth header with service key“ gewählt.
- **Secret `SICHERUNG_KEY`:** mindestens 32 Zeichen. Neu erzeugen mit `openssl rand -hex 24`, dann im Secret **und** dort ersetzen, wo der Cron-Job ihn liest (README, Abschnitt 9).
- **Cron `datensicherung`:** ab Migration 076 alle zwei Minuten in der Nacht statt einmal. Den alten Zeitplan durch den aus README, Abschnitt 9, ersetzen.

## 3. App bauen und hochladen

```bash
npm ci && npm run build
```

Den Ordner `dist` bei Netlify hochladen (er enthält jetzt `_headers` mit den Sicherheits-Headern).

## 4. In der App durchklicken

**Anmelden und Zugänge**
- [ ] Mit deinem Konto anmelden → Übersicht lädt, kein rotes Banner oben.
- [ ] Einstellungen → **Zugänge**: dein Konto „freigeschaltet“, **keine rote Warnung** zur Vorprüfung.

**Zweites Konto (der wichtigste Test)**
- [ ] Supabase → Authentication → Users → **Add user** (z. B. eine zweite eigene Adresse, „Auto Confirm User“).
- [ ] In einem privaten Browserfenster damit anmelden → **„Noch nicht freigeschaltet“** erscheint.
- [ ] Mit deinem Konto unter Zugänge **Freischalten** → im privaten Fenster neu laden → Daten sichtbar.
- [ ] **Sperren** → im privaten Fenster neu laden → wieder „Noch nicht freigeschaltet“.
- [ ] Testkonto danach in Supabase löschen.

**Belege und Dokumente**
- [ ] Rechnung öffnen → PDF-Ansicht wird angezeigt.
- [ ] Wareneingang → Lieferschein als **Foto** hochladen → wird ausgelesen.
- [ ] Einstellungen → Export → CSV in Excel öffnen → Umlaute korrekt.
- [ ] Check-in oder Wareneingang: **Kamera-Scanner** am Handy.

**Kundenseiten (ohne Anmeldung, privates Fenster)**
- [ ] Freigabe-Link aus einem Auftrag öffnen → Freigabe/Frage funktioniert.
- [ ] Kundenportal-Link öffnen → Daten sichtbar.
- [ ] `…/#/termin` → Online-Termin buchbar.

**Funktionen im Hintergrund**
- [ ] Einstellungen → E-Mail-Versand → **Testmail** kommt an.
- [ ] Push-Meldung (falls eingerichtet) kommt an.
- [ ] Datensicherung einmal von Hand auslösen:

```bash
while curl -s -w '\n' -X POST https://<DEIN-PROJEKT>.supabase.co/functions/v1/datensicherung -H "x-sicherung-key: <SICHERUNG_KEY>" | tee /dev/tty | grep -q '"ok":true,"fertig":false'; do sleep 5; done
```

Am Ende muss `"fertig":true` stehen, mit Kopie außer Haus auch `"ausser_haus":true`.

Danach unter Einstellungen → Datensicherung „zuletzt am …“ prüfen.

## 5. Wenn etwas schiefgeht

**Niemand kommt mehr an Daten** („Noch nicht freigeschaltet“ auch für dich) – im SQL-Editor:
```sql
insert into mitarbeiter_zugang (user_id, email) select id, email from auth.users where email = 'deine@adresse.de';
```

**Alle API-Anfragen scheitern** (auch Kundenportal) – Vorprüfung vorübergehend abschalten:
```sql
alter role authenticator reset pgrst.db_pre_request;
notify pgrst, 'reload config';
```
Die Tabellen bleiben über die RLS-Regeln trotzdem geschützt. Fehlermeldung notieren und melden.

**Seite bleibt weiß / „Verbindung blockiert“** im Browser: Die Sicherheits-Header erlauben nur die Supabase-Adresse aus dem Build.
App mit der richtigen `VITE_SUPABASE_URL` neu bauen und hochladen.

Bei Fehlern am hilfreichsten: Text der Fehlermeldung, Ergebnis von `pruefen.sql` und was du gerade geklickt hast.
